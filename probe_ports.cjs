const http = require("http");
function testPort(host, port, path, label) {
  return new Promise((resolve) => {
    const req = http.request({ hostname: host, port: port, path: path, method: "GET", timeout: 3000 }, (res) => {
      let data = "";
      res.on("data", (chunk) => data += chunk);
      res.on("end", () => { console.log(label + " -> " + res.statusCode + " " + data.substring(0, 150)); resolve(); });
    });
    req.on("error", (e) => { console.log(label + " -> ERR:" + e.message); resolve(); });
    req.on("timeout", () => { console.log(label + " -> TIMEOUT"); req.destroy(); resolve(); });
    req.end();
  });
}
async function main() {
  await testPort("127.0.0.1", 7890, "/", "7890:/");
  await testPort("127.0.0.1", 7890, "/v1/models", "7890:/v1/models");
  await testPort("127.0.0.1", 1053, "/", "1053:/");
  await testPort("127.0.0.1", 1053, "/v1/models", "1053:/v1/models");
}
main();
