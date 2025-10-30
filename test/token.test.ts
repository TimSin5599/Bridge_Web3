import { expect } from "chai";
import { ethers } from "hardhat";

describe("CrossChainToken", function () {
  it("deploys and enforces roles for mint and burn", async function () {
    const [admin, alice, bridge] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("CrossChainToken");
    const token = await Token.deploy("Bridge Token", "BRT", admin.address);
    await token.waitForDeployment();

    const DEFAULT_ADMIN_ROLE = await token.DEFAULT_ADMIN_ROLE();
    expect(await token.hasRole(DEFAULT_ADMIN_ROLE, admin.address)).to.equal(true);

    await expect(token.connect(alice).mint(alice.address, ethers.parseUnits("1", 18))).to.be.reverted;

    const MINTER_ROLE = await token.MINTER_ROLE();
    await token.connect(admin).grantRole(MINTER_ROLE, bridge.address);
    await token.connect(bridge).mint(alice.address, ethers.parseUnits("100", 18));
    expect(await token.balanceOf(alice.address)).to.equal(ethers.parseUnits("100", 18));

    const BURNER_ROLE = await token.BURNER_ROLE();
    await token.connect(admin).grantRole(BURNER_ROLE, bridge.address);

    await token.connect(bridge).burn(alice.address, ethers.parseUnits("20", 18));
    expect(await token.balanceOf(alice.address)).to.equal(ethers.parseUnits("80", 18));

    await token.connect(alice).burnSelf(ethers.parseUnits("10", 18));
    expect(await token.balanceOf(alice.address)).to.equal(ethers.parseUnits("70", 18));

    await token.connect(bridge).mint(alice.address, 0); // should be okay (no revert)
    await expect(token.connect(bridge).burn(alice.address, ethers.parseUnits("1000", 18))).to.be.reverted;
  });
});