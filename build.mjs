import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, watch, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL(".", import.meta.url));
const repo = resolve(root, ".upstream");
const web = resolve(repo, "apps/web");
const tag = "v0.1.19-nightly.20261230.7019";
const revision = "1f9a4589f41fcaa452ed8f48c5dc9e78b937d24e";
const patch = resolve(root, "calmer.patch");
// Calmer's icons replace T3 Code's by file name, so the patch leaves them out.
const icons = readdirSync(resolve(root,"brand/public"));
if (process.argv.includes("--save-patch")) {
  writeFileSync(patch, execFileSync("git",["diff","--binary","--",".",...icons.map(file => `:!apps/web/public/${file}`)],{cwd:repo,maxBuffer:1e9}));
  process.exit();
}
function run(cwd, command, ...args) {
  execFileSync(command, args, {cwd,stdio:"inherit",env:{...process.env,T3CODE_WEB_SOURCEMAP:"0"}});
}
if (!existsSync(repo)) run(root,"git","clone","--depth","1","--branch",tag,"https://github.com/pingdotgg/t3code.git",repo);
if (execFileSync("git",["rev-parse","HEAD"],{cwd:repo,encoding:"utf8"}).trim() !== revision)
  throw new Error("Unexpected T3 revision in .upstream");
try {
  execFileSync("git",["apply","--reverse","--check",patch],{cwd:repo,stdio:"pipe"});
} catch {
  run(repo,"git","apply",patch);
}
const src = resolve(root,"src");
const tests = resolve(root,"tests");
const dest = resolve(web,"src/calmer");
const dev = process.argv.includes("--dev");
// Calmer's files go in src/calmer, except the ones that replace or support a T3 file elsewhere.
const elsewhere = {
  "SidebarUsageRings.tsx": resolve(web,"src/components/sidebar/SidebarUsageRings.tsx"),
  "fakeEnvironmentCalmer.ts": resolve(web,"test/fakeEnvironmentCalmer.ts"),
};
const target = file => elsewhere[file] ?? resolve(dest,file);
const filesIn = dir => readdirSync(dir).filter(file => /\.(tsx?|css)$/.test(file));
function sync(dir, file) {
  if (existsSync(resolve(dir,file))) cpSync(resolve(dir,file),target(file));
}
function removeTests() {
  for (const file of filesIn(tests)) rmSync(target(file),{force:true});
  rmSync(resolve(dest,"gallery"),{recursive:true,force:true});
}
mkdirSync(dest,{recursive:true});
removeTests();
for (const file of readdirSync(dest)) if (!existsSync(resolve(src,file))) rmSync(resolve(dest,file),{recursive:true});
for (const file of filesIn(src)) sync(src,file);
for (const file of icons) cpSync(resolve(root,"brand/public",file),resolve(web,"public",file));
if (!existsSync(resolve(repo,"node_modules/.bin/vp")) || (dev && !existsSync(resolve(repo,"scripts/node_modules/@effect/platform-node"))))
  run(repo,"pnpm","install","--frozen-lockfile","--filter","@t3tools/web...","--filter","@t3tools/monorepo", ...(dev ? ["--filter","t3...","--filter","@t3tools/scripts..."] : []));
if (dev) {
  const watcher = watch(src, (_, file) => {
    if (file && /\.(tsx?|css)$/.test(file)) sync(src,file);
  });
  const child = spawn(process.execPath, ["scripts/dev-runner.ts", "dev", "--home-dir",
    resolve(root, ".calmer-dev"), "--host", "127.0.0.1", "--no-seed", "--browser"], {
    cwd:repo, stdio:"inherit", env:{...process.env, PATH:resolve(repo,"node_modules/.bin")+":"+process.env.PATH,
    T3CODE_PORT_OFFSET:"148", T3CODE_DEV_SEED:"0"}
  });
  for (const signal of ["SIGINT","SIGTERM"]) process.once(signal, () => child.kill(signal));
  child.on("exit", code => { watcher.close(); process.exitCode = code ?? 0; });
} else if (process.argv.includes("--test")) {
  // Tests visit .upstream only while they run. Their screenshots and measurements end up in test-output/.
  const names = process.argv.slice(process.argv.indexOf("--test") + 1);
  const output = resolve(root,"test-output");
  for (const file of filesIn(tests)) sync(tests,file);
  try {
    run(web,resolve(repo,"node_modules/.bin/vp"),"test","run",
      ...(names.length ? names.map(name => `src/calmer/${name}.browser.test.tsx`) : ["src/calmer/"]));
  } catch {
    process.exitCode = 1;
  } finally {
    rmSync(output,{recursive:true,force:true});
    if (existsSync(resolve(dest,"gallery"))) cpSync(resolve(dest,"gallery"),output,{recursive:true});
    removeTests();
  }
} else if (process.argv.includes("--check")) {
  run(repo,"node_modules/.bin/effect-tsgo","tsc","--noEmit","-p","apps/web");
} else {
  run(web,resolve(repo,"node_modules/.bin/vp"),"build");
  const dist = resolve(root,"dist");
  rmSync(dist,{recursive:true,force:true});
  cpSync(resolve(web,"dist"),dist,{recursive:true});
  cpSync(resolve(root,"licenses"),resolve(dist,"licenses"),{recursive:true});
  cpSync(resolve(root,"LICENSE"),resolve(dist,"licenses/calmer.txt"));
  console.log("Calmer frontend",dist);
}
