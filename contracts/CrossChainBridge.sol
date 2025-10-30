// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "./CrossChainToken.sol";

contract CrossChainBridge is AccessControl {
    bytes32 public constant ADMIN_ROLE = DEFAULT_ADMIN_ROLE;

    CrossChainToken public token;

    uint256 public depositCounter;
    mapping(uint256 => bool) public processedDeposits;

    event Deposit(
        address indexed from,
        address indexed to,
        uint256 amount,
        uint256 indexed depositId
    );

    event MintCompleted(
        address indexed to,
        uint256 amount,
        uint256 indexed depositId
    );

    constructor(address tokenAddress, address admin) {
        require(tokenAddress != address(0), "Invalid token address");

        token = CrossChainToken(tokenAddress);

        if (admin == address(0)) {
            _grantRole(ADMIN_ROLE, msg.sender);
        } else {
            _grantRole(ADMIN_ROLE, admin);
        }
    }

    function deposit(uint256 amount, address to) external {
        require(to != address(0), "Invalid recipient");
        require(amount > 0, "Amount must be > 0");

        depositCounter++;
        uint256 depositId = depositCounter;

        token.burn(msg.sender, amount);

        emit Deposit(msg.sender, to, amount, depositId);
    }

    function mint(
        address to,
        uint256 amount,
        uint256 depositId
    ) external onlyRole(ADMIN_ROLE) {
        require(to != address(0), "Invalid recipient");
        require(amount > 0, "Amount must be > 0");
        require(!processedDeposits[depositId], "Deposit already processed");

        processedDeposits[depositId] = true;

        token.mint(to, amount);

        emit MintCompleted(to, amount, depositId);
    }

    function grantBridgeAdmin(address newAdmin) external onlyRole(ADMIN_ROLE) {
        _grantRole(ADMIN_ROLE, newAdmin);
    }
}