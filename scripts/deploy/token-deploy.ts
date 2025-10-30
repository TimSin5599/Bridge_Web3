import { ethers } from "hardhat";
import * as dotenv from "dotenv";
dotenv.config();

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  const Token = await ethers.getContractFactory("CrossChainToken");
  const token = await Token.deploy("Bridge Token", "BRT", deployer.address);
  await token.waitForDeployment();

  console.log("Token deployed to:", token.target);
  console.log("Admin:", deployer.address);

  const MINTER_ROLE = await token.MINTER_ROLE();
  const BURNER_ROLE = await token.BURNER_ROLE();
  console.log("MINTER_ROLE:", MINTER_ROLE);
  console.log("BURNER_ROLE:", BURNER_ROLE);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});