const http = require("http");
// Step 1: Register
const regData = JSON.stringify({
  email: "codex-test-20260629@test.local",
  password: "TestPass1234",
  name: "Codex Test"
});
const regReq = http.request({
  hostname: "localhost", port: 3000, path: "/api/auth/register", method: "POST",
  headers: { "content-type": "application/json" },
  timeout: 10000
}, (res) => {
  let body = "";
  res.on("data", (c) => body += c);
  res.on("end", () => console.log("REGISTER:" + res.statusCode + " " + body.substring(0, 300)));
});
regReq.on("error", (e) => console.log("REG_ERR:" + e.message));
regReq.write(regData); regReq.end();
