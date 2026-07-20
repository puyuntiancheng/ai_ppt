const http = require("http");
const data = JSON.stringify({
  model: "gpt-5.5",
  temperature: 0.2,
  response_format: { type: "json_object" },
  messages: [
    { role: "system", content: "Return only valid JSON: {\"ok\": true, \"model\": \"...\"}" },
    { role: "user", content: "What model are you? Reply with JSON." }
  ]
});
const req = http.request({
  hostname: "192.168.128.18", port: 8317, path: "/v1/chat/completions", method: "POST",
  headers: { "content-type": "application/json", "authorization": "Bearer sk-irwOi09WRFFxRmLuoPuCheng" },
  timeout: 30000
}, (res) => {
  let body = "";
  res.on("data", (c) => body += c);
  res.on("end", () => console.log("STATUS:" + res.statusCode + " BODY:" + body.substring(0, 500)));
});
req.on("error", (e) => console.log("ERROR:" + e.message));
req.on("timeout", () => { console.log("TIMEOUT"); req.destroy(); });
req.write(data); req.end();
