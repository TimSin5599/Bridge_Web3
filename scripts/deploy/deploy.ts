import { ethers } from "hardhat";

async function main() {
  console.log("🚀 Deploying contracts...");
  
  const [deployer] = await ethers.getSigners();
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)));

  const Token = await ethers.getContractFactory("CrossChainToken");
  const token = await Token.deploy(
    "Bridge Token", 
    "BRT", 
    deployer.address
  );
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("✅ Token deployed:", tokenAddress);

  const Bridge = await ethers.getContractFactory("CrossChainBridge");
  const bridge = await Bridge.deploy(tokenAddress, deployer.address);
  await bridge.waitForDeployment();
  const bridgeAddress = await bridge.getAddress();
  console.log("✅ Bridge deployed:", bridgeAddress);

  const MINTER_ROLE = await token.MINTER_ROLE();
  const BURNER_ROLE = await token.BURNER_ROLE();

  await token.grantRole(MINTER_ROLE, bridgeAddress);
  await token.grantRole(BURNER_ROLE, bridgeAddress);
  console.log("✅ Roles configured");

  console.log("\n📋 Add to your .env file:");
  console.log(`TOKEN_ADDRESS=${tokenAddress}`);
  console.log(`BRIDGE_ADDRESS=${bridgeAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});