import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, watch } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL(".", import.meta.url));
const repo = resolve(root, ".upstream");
const web = resolve(repo, "apps/web");
const tag = "v0.1.19-nightly.20261227.6872";
const revision = "848b8928f6db2b8894240ddb46484725aa17057d";
const patch = resolve(root, "calmer.patch");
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
const dest = resolve(web,"src/calmer");
mkdirSync(dest,{recursive:true});
const dev = process.argv.includes("--dev");
const sources = new Map(["ThreadRequest.tsx", "threadAsk.ts", "Profiles.tsx", "ProfileEditor.tsx", "IconPopover.tsx", "profilePages.ts", "FooterItems.tsx", "ComposerMeta.tsx", "Status.tsx", "calmer.css", "calmerMotion.ts", "chatFold.ts", "readingSize.ts", "ReadingSizeRow.tsx", "imageFlight.ts", "icons.tsx"].map(file => [file, resolve(dest, file)]));
sources.set("SidebarUsageRings.tsx", resolve(web,"src/components/sidebar/SidebarUsageRings.tsx"));
function sync(file) {
  const from = resolve(root, "src", file);
  if (sources.has(file) && existsSync(from)) cpSync(from, sources.get(file));
}
for (const file of sources.keys()) sync(file);
if (!existsSync(resolve(repo,"node_modules/.bin/vp")) || (dev && !existsSync(resolve(repo,"scripts/node_modules/@effect/platform-node"))))
  run(repo,"pnpm","install","--frozen-lockfile","--filter","@t3tools/web...","--filter","@t3tools/monorepo", ...(dev ? ["--filter","t3...","--filter","@t3tools/scripts..."] : []));
if (dev) {
  const watcher = watch(resolve(root, "src"), (_, file) => {
    if (file && sources.has(file)) sync(file);
  });
  const child = spawn(process.execPath, ["scripts/dev-runner.ts", "dev", "--home-dir",
    resolve(root, ".calmer-dev"), "--host", "127.0.0.1", "--no-seed", "--browser"], {
    cwd:repo, stdio:"inherit", env:{...process.env, PATH:resolve(repo,"node_modules/.bin")+":"+process.env.PATH,
    T3CODE_PORT_OFFSET:"148", T3CODE_DEV_SEED:"0"}
  });
  for (const signal of ["SIGINT","SIGTERM"]) process.once(signal, () => child.kill(signal));
  child.on("exit", code => { watcher.close(); process.exitCode = code ?? 0; });
} else if (process.argv.includes("--check")) {
  run(repo,"node_modules/.bin/effect-tsgo","tsc","--noEmit","-p","apps/web");
} else {
  run(web,resolve(repo,"node_modules/.bin/vp"),"build");
  const dist = resolve(root,"dist");
  rmSync(dist,{recursive:true,force:true});
  cpSync(resolve(web,"dist"),dist,{recursive:true});
  cpSync(resolve(root,"licenses"),resolve(dist,"licenses"),{recursive:true});
  console.log("Calmer frontend",dist);
}
