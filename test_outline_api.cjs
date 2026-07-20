const http = require("http");
// Test outline endpoint timing
const data = JSON.stringify({
  projectId: "cmqynuxzv00016ndnc0bfhk1t",
  topic: "test",
  pageCount: 5,
  language: "zh-CN",
  templateId: "business-report"
});
const req = http.request({
  hostname: "localhost", port: 3000, path: "/api/ai/outline", method: "POST",
  headers: { "content-type": "application/json" },
  timeout: 10000
}, (res) => {
  let body = "";
  res.on("data", (c) => body += c);
  res.on("end", () => console.log("OUTLINE_STATUS:" + res.statusCode + " BODY:" + body.substring(0, 300)));
});
req.on("error", (e) => console.log("OUTLINE_ERROR:" + e.message));
req.on("timeout", () => { console.log("OUTLINE_TIMEOUT"); req.destroy(); });
req.write(data); req.end();
