const fs = require("fs");
const path = require("path");

const dirs = ["src/app/[locale]/(admin)", "src/components/erp"];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith(".tsx")) fix(p);
  }
}

function fix(file) {
  const old = fs.readFileSync(file, "utf8");
  let s = old
    // icon={<... />} on MetricCard
    .replace(/(<MetricCard\b[^<]*?)\s+icon=\{<(?:[^{}<>]|\{[^{}]*\})*?\/>\}/g, "$1")
    // icon="..." on Kpi
    .replace(/<Kpi\s+icon="\w+"/g, "<Kpi")
    // Kpi definition
    .replace(/const Kpi = \(\{ icon, /, "const Kpi = ({ ")
    .replace(/icon: keyof typeof ICONS; /, "");

  // remove unused Icon code
  if (!/<Icon\b/.test(s)) {
    s = s
      .replace(/const ICONS = \{[\s\S]*?\n\};\r?\n/, "")
      .replace(/const Icon = [\s\S]*?<\/svg>\r?\n\);\r?\n/, "");
  }

  if (s !== old) {
    fs.writeFileSync(file, s);
    console.log("Fixed:", file);
  }
}

dirs.forEach(walk);