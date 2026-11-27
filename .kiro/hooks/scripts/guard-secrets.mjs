// PreToolUse hook: Kiro passes the tool call as JSON on stdin. Exit 2 blocks the call.
let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  const text = raw.toLowerCase();
  const writesEnv = /["'][^"']*[\/]?\.env(\.[a-z]+)?["']/.test(text) && !text.includes(".env.example");
  const hasToken = /vercel_blob_rw_[a-z0-9]{8,}/i.test(raw);
  if (writesEnv || hasToken) {
    console.error("Blocked: secrets belong in environment variables, not in files the agent writes.");
    process.exit(2);
  }
  process.exit(0);
});
