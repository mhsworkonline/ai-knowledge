#!/usr/bin/env node
/**
 * Commits all changes and pushes to https://github.com/mhsworkonline/ai-knowledge
 * Usage: node deploy.js ["optional commit message"]
 */
const { execSync } = require("child_process");

const REMOTE_URL = "https://github.com/mhsworkonline/ai-knowledge.git";
const BRANCH = "main";

function run(cmd, opts = {}) {
  console.log(`$ ${cmd}`);
  return execSync(cmd, { stdio: "inherit", ...opts });
}

function runCapture(cmd) {
  return execSync(cmd, { stdio: ["pipe", "pipe", "pipe"] }).toString().trim();
}

function main() {
  try {
    runCapture("git rev-parse --is-inside-work-tree");
  } catch {
    run("git init");
  }

  let remotes = "";
  try {
    remotes = runCapture("git remote");
  } catch {
    remotes = "";
  }

  if (!remotes.split("\n").includes("origin")) {
    run(`git remote add origin ${REMOTE_URL}`);
  }

  run("git add -A");

  let hasChanges = true;
  try {
    runCapture("git diff --cached --quiet");
    hasChanges = false;
  } catch {
    hasChanges = true;
  }

  if (!hasChanges) {
    console.log("No changes to commit.");
  } else {
    const message = process.argv[2] || `Deploy: ${new Date().toISOString()}`;
    run(`git commit -m "${message.replace(/"/g, '\\"')}"`);
  }

  run(`git branch -M ${BRANCH}`);
  run(`git push -u origin ${BRANCH}`);

  console.log("\nPushed to https://github.com/mhsworkonline/ai-knowledge");
}

main();
