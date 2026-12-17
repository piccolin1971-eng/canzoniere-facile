import { readFileSync } from "fs";

const buf = readFileSync("c:/Users/picco/Desktop/Canzonieri/ParrocchiaDuomoLoreto_LibroCanti.pdf");
const s = buf.toString("latin1");
const urls = [...s.matchAll(/https?:\/\/[^\s<>()]+/g)].map((m) => m[0]);
console.log("URLs in PDF:", urls.length);
for (const u of urls) console.log(u);

let i = 0;
let c = 0;
while (i < buf.length - 1) {
  if (buf[i] === 0xff && buf[i + 1] === 0xd8) {
    for (let j = i + 2; j < buf.length - 1; j++) {
      if (buf[j] === 0xff && buf[j + 1] === 0xd9) {
        console.log("jpeg", ++c, "bytes", j + 2 - i);
        i = j + 1;
        break;
      }
    }
    i++;
  } else i++;
}

// PNG signature
let png = 0;
for (let k = 0; k < buf.length - 4; k++) {
  if (buf[k] === 0x89 && buf[k + 1] === 0x50 && buf[k + 2] === 0x4e && buf[k + 3] === 0x47) png++;
}
console.log("PNG signatures:", png);
