import { ethers, Contract, Wallet, JsonRpcProvider, EventLog } from 'ethers';
import * as dotenv from 'dotenv';

dotenv.config();

export interface DepositEvent {
    from: string;
    to: string;
    amount: bigint;
    depositId: bigint;
  }
  
  export interface MintCompletedEvent {
    to: string;
    amount: bigint;
    depositId: bigint;
  }
  
  export interface BridgeConfig {
    networkA: NetworkConfig;
    networkB: NetworkConfig;
  }
  
  export interface NetworkConfig {
    rpcUrl: string;
    bridgeAddress: string;
    tokenAddress: string;
    privateKey: string;
    chainId: number;
    name: string;
  }
  
  export interface RelayStatus {
    isRunning: boolean;
    networks: string[];
    walletAddresses: {
      networkA: string;
      networkB: string;
    };
  }

class BridgeRelay {
  private providerA: JsonRpcProvider;
  private providerB: JsonRpcProvider;
  private walletA: Wallet;
  private walletB: Wallet;
  private bridgeA: Contract;
  private bridgeB: Contract;
  private isRunning: boolean = false;

  constructor(private config: BridgeConfig) {
    this.providerA = new JsonRpcProvider(config.networkA.rpcUrl, undefined, {
        staticNetwork: true,
        batchMaxCount: 1,
        polling: true,
      });
    
    this.providerB = new JsonRpcProvider(config.networkB.rpcUrl, undefined, {
        staticNetwork: true,
        batchMaxCount: 1,
        polling: true,
    });
    
    this.walletA = new Wallet(config.networkA.privateKey, this.providerA);
    this.walletB = new Wallet(config.networkB.privateKey, this.providerB);

    const BridgeABI = [
        "function deposit(uint256 amount, address to) external",
        "function mint(address to, uint256 amount, uint256 depositId) external",
        "function grantBridgeAdmin(address newAdmin) external",
        "function depositCounter() external view returns (uint256)",
        "function processedDeposits(uint256) external view returns (bool)",
        "function ADMIN_ROLE() external view returns (bytes32)",
        "function hasRole(bytes32 role, address account) external view returns (bool)",
        "event Deposit(address indexed from, address indexed to, uint256 amount, uint256 indexed depositId)",
        "event MintCompleted(address indexed to, uint256 amount, uint256 indexed depositId)"
      ];
    
    this.bridgeA = new Contract(
      config.networkA.bridgeAddress,
      BridgeABI,
      this.walletA
    );
    
    this.bridgeB = new Contract(
      config.networkB.bridgeAddress,
      BridgeABI,
      this.walletB
    );

    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    this.providerA.on('error', (error) => {
      console.error('❌ Provider A error:', error);
    });

    this.providerB.on('error', (error) => {
      console.error('❌ Provider B error:', error);
    });
  }

  public async start(): Promise<void> {
    if (this.isRunning) {
      console.log('⚠️ Server is already running');
      return;
    }

    this.isRunning = true;
    console.log('🚀 Starting Cross-Chain Bridge Relay Server...');
    
    try {
      await this.checkConnections();
            
      await this.startEventListeners();
      
      console.log('✅ Bridge Relay Server started successfully');
      this.logNetworkInfo();
      
    } catch (error) {
      console.error('❌ Failed to start server:', error);
      this.isRunning = false;
      throw error;
    }
  }

  public stop(): void {
    this.isRunning = false;
    console.log('🛑 Stopping Bridge Relay Server...');
    
    this.bridgeA.removeAllListeners();
    this.bridgeB.removeAllListeners();
    
    console.log('✅ Bridge Relay Server stopped');
  }

  private async checkConnections(): Promise<void> {
    console.log('🔗 Checking network connections...');
    
    try {
      const [blockA, blockB, balanceA, balanceB] = await Promise.all([
        this.providerA.getBlockNumber(),
        this.providerB.getBlockNumber(),
        this.providerA.getBalance(this.walletA.address),
        this.providerB.getBalance(this.walletB.address)
      ]);

      console.log(`📦 Network A (${this.config.networkA.name}): Block ${blockA}`);
      console.log(`📦 Network B (${this.config.networkB.name}): Block ${blockB}`);
      console.log(`💰 Balance A: ${ethers.formatEther(balanceA)} ETH`);
      console.log(`💰 Balance B: ${ethers.formatEther(balanceB)} ETH`);

    } catch (error) {
      console.error('❌ Network connection check failed:', error);
      throw error;
    }
  }

  private async startEventListeners(): Promise<void> {
    this.bridgeA.on('Deposit', async (from: string, to: string, amount: bigint, depositId: bigint, event: EventLog) => {
      await this.handleDepositEvent(
        'A→B',
        { from, to, amount, depositId },
        this.bridgeB
      );
    });

    this.bridgeB.on('Deposit', async (from: string, to: string, amount: bigint, depositId: bigint, event: EventLog) => {
      await this.handleDepositEvent(
        'B→A',
        { from, to, amount, depositId },
        this.bridgeA
      );
    });

    console.log('👂 Event listeners started for both directions');
  }

  private async handleDepositEvent(
    direction: string,
    event: DepositEvent,
    targetBridge: Contract
  ): Promise<void> {
    if (!this.isRunning) return;

    const { from, to, amount, depositId } = event;
    
    console.log(`\n📥 [${direction}] New Deposit Event:`);
    console.log(`   From: ${from}`);
    console.log(`   To: ${to}`);
    console.log(`   Amount: ${ethers.formatEther(amount)} tokens`);
    console.log(`   Deposit ID: ${depositId}`);
    console.log(`   Timestamp: ${new Date().toISOString()}`);

    try {
      const isProcessed = await targetBridge.processedDeposits(depositId);
      if (isProcessed) {
        console.log(`⚠️ [${direction}] Deposit ${depositId} already processed, skipping...`);
        return;
      }

      console.log(`🔄 [${direction}] Processing deposit ${depositId}...`);

      const tx = await targetBridge.mint(to, amount, depositId);
      console.log(`📤 [${direction}] Mint transaction sent: ${tx.hash}`);

      const receipt = await tx.wait();
      console.log(`✅ [${direction}] Mint completed in block ${receipt?.blockNumber}`);
      console.log(`🎉 [${direction}] Successfully bridged ${ethers.formatEther(amount)} tokens`);

      this.logTransactionSuccess(direction, tx.hash, depositId);

    } catch (error: any) {
      console.error(`❌ [${direction}] Failed to process deposit ${depositId}:`, error);
      
      if (error.reason) {
        console.error(`   Reason: ${error.reason}`);
      }
      
      if (error.code) {
        console.error(`   Error code: ${error.code}`);
      }
      
      if (error.info && error.info.error) {
        console.error(`   Contract error: ${JSON.stringify(error.info.error)}`);
      }
    }
  }

  private logNetworkInfo(): void {
    console.log('\n🌐 Network Configuration:');
    console.log(`   Network A: ${this.config.networkA.name}`);
    console.log(`   Bridge A: ${this.config.networkA.bridgeAddress}`);
    console.log(`   Wallet A: ${this.walletA.address}`);
    console.log(`   Network B: ${this.config.networkB.name}`);
    console.log(`   Bridge B: ${this.config.networkB.bridgeAddress}`);
    console.log(`   Wallet B: ${this.walletB.address}`);
    console.log('────────────────────────────────────────────');
  }

  private logTransactionSuccess(direction: string, txHash: string, depositId: bigint): void {
    console.log('✨'.repeat(20));
    console.log(`✨ TRANSACTION SUCCESS [${direction}] ✨`);
    console.log(`✨ Deposit ID: ${depositId} ✨`);
    console.log(`✨ TX Hash: ${txHash} ✨`);
    console.log(`✨ Timestamp: ${new Date().toISOString()} ✨`);
    console.log('✨'.repeat(20));
  }

  public getStatus(): { isRunning: boolean; networks: string[] } {
    return {
      isRunning: this.isRunning,
      networks: [this.config.networkA.name, this.config.networkB.name]
    };
  }
}

const config: BridgeConfig = {
  networkA: {
    rpcUrl: process.env.NETWORK_A_RPC!,
    bridgeAddress: process.env.NETWORK_A_BRIDGE_ADDRESS!,
    tokenAddress: process.env.NETWORK_A_TOKEN_ADDRESS!,
    privateKey: process.env.PRIVATE_KEY!,
    chainId: parseInt(process.env.NETWORK_A_CHAIN_ID!),
    name: process.env.NETWORK_A_NAME || 'Sepolia'
  },
  networkB: {
    rpcUrl: process.env.NETWORK_B_RPC!,
    bridgeAddress: process.env.NETWORK_B_BRIDGE_ADDRESS!,
    tokenAddress: process.env.NETWORK_B_TOKEN_ADDRESS!,
    privateKey: process.env.PRIVATE_KEY!,
    chainId: parseInt(process.env.NETWORK_B_CHAIN_ID!),
    name: process.env.NETWORK_B_NAME || 'BNB Testnet'
  }
};

function validateConfig(config: BridgeConfig): void {
  const required = [
    'NETWORK_A_RPC', 'NETWORK_B_RPC', 
    'NETWORK_A_BRIDGE_ADDRESS', 'NETWORK_B_BRIDGE_ADDRESS',
    'PRIVATE_KEY'
  ];

  for (const key of required) {
    if (!process.env[key]) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  console.log('✅ Configuration validated successfully');
}

async function main() {
  try {
    validateConfig(config);
    const relay = new BridgeRelay(config);
    
    process.on('SIGINT', () => {
      console.log('\n🛑 Received SIGINT, shutting down gracefully...');
      relay.stop();
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
      relay.stop();
      process.exit(0);
    });

    await relay.start();
    
  } catch (error) {
    console.error('❌ Failed to start bridge relay:', error);
    process.exit(1);
  }
}

main().catch(console.error);

export { BridgeRelay };