const http = require("http");
function testReq(host, port, path, method, body) {
  return new Promise((resolve) => {
    const opts = { hostname: host, port: port, path: path, method: method, timeout: 3000, headers: { "content-type": "application/json" } };
    const req = http.request(opts, (res) => {
      let data = "";
      res.on("data", (chunk) => data += chunk);
      res.on("end", () => { console.log(method + " " + path + " -> " + res.statusCode + " " + data.substring(0, 200)); resolve(); });
    });
    req.on("error", (e) => { console.log(method + " " + path + " -> ERR:" + e.message); resolve(); });
    if (body) req.write(body);
    req.end();
  });
}
async function main() {
  await testReq("127.0.0.1", 7890, "/v1/chat/completions", "POST", JSON.stringify({model:"aicode",messages:[{role:"user",content:"hi"}]}));
  await testReq("127.0.0.1", 7890, "/api/generate", "POST", JSON.stringify({prompt:"test"}));
  await testReq("127.0.0.1", 7890, "/health", "GET");
  await testReq("127.0.0.1", 7890, "/proxy/http://192.168.128.18:8317/v1/models", "GET");
}
main();
