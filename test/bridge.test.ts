import { expect } from "chai";
import { ethers } from "hardhat";

describe("CrossChainBridge", function () {
  let deployer: any;
  let alice: any;
  let bob: any;
  let bridgeAdmin: any;
  let attacker: any;

  let Token: any;
  let Bridge: any;
  let token: any;
  let bridge: any;

  const ONE_THOUSAND: bigint = ethers.parseUnits("1000", 18);
  const ONE_HUNDRED: bigint = ethers.parseUnits("100", 18);
  const FIFTY: bigint = ethers.parseUnits("50", 18);
  const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

  beforeEach(async () => {
    [deployer, alice, bob, bridgeAdmin, attacker] = await ethers.getSigners();
    
    Token = await ethers.getContractFactory("CrossChainToken");
    token = await Token.deploy("Bridge Token", "BRT", deployer.address);
    await token.waitForDeployment();

    Bridge = await ethers.getContractFactory("CrossChainBridge");
    bridge = await Bridge.deploy(token.target, bridgeAdmin.address);
    await bridge.waitForDeployment();

    const MINTER_ROLE: string = await token.MINTER_ROLE();
    const BURNER_ROLE: string = await token.BURNER_ROLE();
    await token.connect(deployer).grantRole(MINTER_ROLE, bridge.target);
    await token.connect(deployer).grantRole(BURNER_ROLE, bridge.target);

    await bridge.connect(bridgeAdmin).mint(alice.address, ONE_THOUSAND, 1n);
  });

  it("deposit burns tokens from sender and emits Deposit event", async function () {
    expect(await token.balanceOf(alice.address)).to.equal(ONE_THOUSAND);

    await expect(bridge.connect(alice).deposit(ONE_HUNDRED, bob.address))
      .to.emit(bridge, "Deposit")
      .withArgs(alice.address, bob.address, ONE_HUNDRED, 1n);

    expect(await token.balanceOf(alice.address)).to.equal(ONE_THOUSAND - ONE_HUNDRED);
  });

  it("mint can be called only by bridge admin and prevents double minting", async function () {
    await expect(bridge.connect(alice).deposit(FIFTY, bob.address))
      .to.emit(bridge, "Deposit");

    const depositId = 2n;

    await expect(
      bridge.connect(attacker).mint(bob.address, FIFTY, depositId)
    ).to.be.reverted;

    await expect(
      bridge.connect(bridgeAdmin).mint(bob.address, 0n, depositId)
    ).to.be.revertedWith("Amount must be > 0");

    await expect(bridge.connect(bridgeAdmin).mint(bob.address, FIFTY, depositId))
      .to.emit(bridge, "MintCompleted")
      .withArgs(bob.address, FIFTY, depositId);

    expect(await token.balanceOf(bob.address)).to.equal(FIFTY);

    await expect(
      bridge.connect(bridgeAdmin).mint(bob.address, FIFTY, depositId)
    ).to.be.revertedWith("Deposit already processed");
  });

  it("only bridge (with token roles) can burn/mint at token level; direct calls by attacker revert", async function () {
    await expect(token.connect(attacker).burnSelf(ethers.parseUnits("1", 18))).to.be.reverted;
    await expect(token.connect(attacker).burn(alice.address, ethers.parseUnits("1", 18))).to.be.reverted;

    await expect(token.connect(attacker).mint(bob.address, ethers.parseUnits("1", 18))).to.be.reverted;

    await expect(bridge.connect(alice).deposit(ethers.parseUnits("10", 18), bob.address))
      .to.emit(bridge, "Deposit");

    const depositId = 2n;
    await expect(bridge.connect(bridgeAdmin).mint(bob.address, ethers.parseUnits("10", 18), depositId))
      .to.emit(bridge, "MintCompleted");
  });

  it("mint reverts for an already processed deposit and invalid recipient", async function () {
    await expect(bridge.connect(bridgeAdmin).mint(ZERO_ADDRESS, FIFTY, 999n))
      .to.be.revertedWith("Invalid recipient");

    await expect(bridge.connect(alice).deposit(FIFTY, bob.address))
      .to.emit(bridge, "Deposit");

    const depositId = 2n;

    await bridge.connect(bridgeAdmin).mint(bob.address, FIFTY, depositId);

    await expect(bridge.connect(bridgeAdmin).mint(bob.address, FIFTY, depositId))
      .to.be.revertedWith("Deposit already processed");
  });

  it("should correctly track deposit counter", async function () {
    expect(await bridge.depositCounter()).to.equal(0n);

    await bridge.connect(alice).deposit(ONE_HUNDRED, bob.address);
    expect(await bridge.depositCounter()).to.equal(1n);

    await bridge.connect(alice).deposit(FIFTY, bob.address);
    expect(await bridge.depositCounter()).to.equal(2n);
  });
});