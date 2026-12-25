// Builds third-party-licenses.txt from what is actually installed, so the
// notices shipped with the app cannot drift from the bundled versions.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(fileURLToPath(new URL(path, root)), "utf8").trim();

// Build tools whose runtime code ends up in the built app.
const BUNDLED_TOOLS = [
  "vite-plugin-pwa",
  "workbox-core",
  "workbox-precaching",
  "workbox-routing",
  "workbox-strategies",
  "workbox-window",
];

// Code that is copied into the app without being its own npm dependency.
const VENDORED = [
  { name: "Lucide / Feather icons", license: "ISC and MIT", file: "licenses/lucide.txt" },
  { name: "Draco 3D decoder (Google)", license: "Apache-2.0", file: "licenses/apache-2.0.txt" },
  { name: "meshoptimizer decoder", license: "MIT", file: "licenses/meshoptimizer.txt" },
  { name: "Alert sounds (Pixabay)", license: "Pixabay Content License", file: "licenses/audio.txt" },
];

function packageEntry(name) {
  const dir = `node_modules/${name}`;
  const pkg = JSON.parse(read(`${dir}/package.json`));
  const file = readdirSync(fileURLToPath(new URL(`${dir}/`, root))).find((entry) =>
    /^licen[cs]e(\.(md|txt))?$/i.test(entry),
  );
  if (!file || !existsSync(fileURLToPath(new URL(`${dir}/${file}`, root)))) {
    throw new Error(`No license file found for ${name}`);
  }
  return {
    name: `${name} ${pkg.version}`,
    license: pkg.license,
    text: read(`${dir}/${file}`),
  };
}

export function thirdPartyNotices() {
  const dependencies = Object.keys(JSON.parse(read("package.json")).dependencies);
  const entries = [
    ...[...dependencies, ...BUNDLED_TOOLS].map(packageEntry),
    ...VENDORED.map(({ name, license, file }) => ({ name, license, text: read(file) })),
  ];
  const rule = "=".repeat(72);
  return [
    "PitBeacon: third-party software, fonts and icons",
    "",
    ...entries.map((entry) => `- ${entry.name} (${entry.license})`),
    "",
    ...entries.map((entry) => `${rule}\n${entry.name} (${entry.license})\n${rule}\n\n${entry.text}\n`),
  ].join("\n");
}

/** Serves the notices in dev and writes them, with our LICENSE, into the build. */
export function licenseFiles() {
  const files = {
    "third-party-licenses.txt": thirdPartyNotices,
    "LICENSE.txt": () => read("LICENSE"),
  };
  return {
    name: "pitbeacon-license-files",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const build = files[String(request.url).split("?")[0].slice(1)];
        if (!build) return next();
        response.setHeader("Content-Type", "text/plain; charset=utf-8");
        response.end(build());
      });
    },
    generateBundle() {
      for (const [fileName, build] of Object.entries(files)) {
        this.emitFile({ type: "asset", fileName, source: build() });
      }
    },
  };
}
