const http = require("http");
const options = {
  hostname: "192.168.128.18",
  port: 8317,
  path: "/v1/models",
  method: "GET",
  timeout: 5000
};
const req = http.request(options, (res) => {
  let data = "";
  res.on("data", (chunk) => data += chunk);
  res.on("end", () => console.log("STATUS:" + res.statusCode + " BODY:" + data.substring(0, 200)));
});
req.on("error", (e) => console.log("ERROR:" + e.message));
req.on("timeout", () => { console.log("TIMEOUT"); req.destroy(); });
req.end();
