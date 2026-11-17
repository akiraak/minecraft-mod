// モンスターの強調表示（試し用）のリソースパックを、Mojang の bedrock-samples から作る。
//
// 使い方: node addons/mob-highlight/generate.mjs <bedrock-samples のディレクトリ>
//   bedrock-samples はゲームの版に近いタグを使う（2026-11-16 は v1.26.60.5）。
//   要るのは behavior_pack/entities と resource_pack/{entity,models} だけ。
//
// やること:
// - ビヘイビアの定義で type_family に "monster" を持つエンティティを集める（ボスは除く）
// - それぞれのクライアントエンティティを写し、強調表示の殻を 3 通り足す。
//   どれを出すかは、モンスターごとに見た目の側で乱数を 1 回引いて決める
// - 殻の形は、バニラの形の部品をすべて膨らませて作る（帯電クリーパーと同じやり方）
// 書き出す先は、このファイルの隣の resource_pack/（manifest.json などの手で書いたものは残す）。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const samplesDir = process.argv[2];
if (!samplesDir) {
  console.error("使い方: node generate.mjs <bedrock-samples のディレクトリ>");
  process.exit(1);
}
const packDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "resource_pack");

// ボスは強調しなくても見えるので外す。
const EXCLUDE = new Set(["minecraft:ender_dragon", "minecraft:wither"]);
// 殻を本体よりどれだけ膨らませるか（ピクセル）。帯電クリーパーは 2.0。
const SHELL_INFLATE = 1.0;
// カメラからこのブロック数以内のときだけ殻を出す。
const MAX_DISTANCE = 16;
// 方法ごとの、マテリアル・テクスチャ・名前。並びの番号が乱数の値にあたる。
const STYLES = [
  { name: "glow", material: "charged_creeper", texture: "green" },
  { name: "outline", material: "mobhl_outline", texture: "yellow" },
  { name: "xray", material: "mobhl_xray", texture: "red" },
];
const STYLE_VARIABLE = "variable.mobhl_style";

/** コメントと末尾のカンマがある JSON（バニラのファイルに多い）を読む。 */
function parseJsonc(text) {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\") out += text[++i];
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2) + 1;
    } else {
      out += c;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

function readJsonc(file) {
  return parseJsonc(fs.readFileSync(file, "utf8"));
}

function jsonFiles(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...jsonFiles(full));
    else if (entry.name.endsWith(".json")) result.push(full);
  }
  return result.sort();
}

// ---- モンスターの一覧 ----

function findMonsters() {
  const monsters = [];
  for (const file of jsonFiles(path.join(samplesDir, "behavior_pack/entities"))) {
    const entity = readJsonc(file)["minecraft:entity"];
    if (!entity) continue;
    const id = entity.description.identifier;
    const groups = [entity.components, ...Object.values(entity.component_groups ?? {})];
    const isMonster = groups.some((g) =>
      g?.["minecraft:type_family"]?.family?.includes("monster"),
    );
    if (isMonster && !EXCLUDE.has(id)) monsters.push(id);
  }
  return monsters.sort();
}

// ---- 形の定義 ----

/**
 * 形の識別子 → { formatVersion, geometry（その形式のままの中身）, legacy }
 * 古い形式（"geometry.a:geometry.b" で親を受け継ぐ）は、親の部品を混ぜて平らにする。
 */
function loadGeometries() {
  const legacyRaw = new Map(); // 識別子 → { parent, body, formatVersion }
  const result = new Map();
  for (const file of jsonFiles(path.join(samplesDir, "resource_pack/models"))) {
    let json;
    try {
      json = readJsonc(file);
    } catch {
      continue;
    }
    const formatVersion = json.format_version ?? "1.8.0";
    if (Array.isArray(json["minecraft:geometry"])) {
      for (const geo of json["minecraft:geometry"]) {
        result.set(geo.description.identifier, { formatVersion, geometry: geo, legacy: false });
      }
      continue;
    }
    for (const [key, body] of Object.entries(json)) {
      if (!key.startsWith("geometry.")) continue;
      const [id, parent] = key.split(":");
      legacyRaw.set(id, { parent, body, formatVersion });
    }
  }
  const resolve = (id, depth = 0) => {
    const raw = legacyRaw.get(id);
    if (!raw || depth > 10) return undefined;
    if (!raw.parent) return structuredClone(raw.body);
    const parent = resolve(raw.parent, depth + 1) ?? {};
    const merged = { ...parent, ...structuredClone(raw.body) };
    const bones = (parent.bones ?? []).map((b) => structuredClone(b));
    for (const bone of raw.body.bones ?? []) {
      const index = bones.findIndex((b) => b.name === bone.name);
      if (index >= 0) bones[index] = { ...bones[index], ...structuredClone(bone) };
      else bones.push(structuredClone(bone));
    }
    merged.bones = bones;
    return merged;
  };
  for (const [id, raw] of legacyRaw) {
    result.set(id, { formatVersion: raw.formatVersion, geometry: resolve(id), legacy: true });
  }
  return result;
}

function inflateBones(bones) {
  return (bones ?? []).map((bone) => ({
    ...bone,
    cubes: bone.cubes?.map((cube) => ({ ...cube, inflate: (cube.inflate ?? 0) + SHELL_INFLATE })),
  }));
}

/** 殻の形のファイルの中身を作る。 */
function makeShellGeometry(source, shellId) {
  if (source.legacy) {
    const body = { ...source.geometry, bones: inflateBones(source.geometry.bones) };
    return { format_version: source.formatVersion, [shellId]: body };
  }
  const geo = structuredClone(source.geometry);
  geo.description.identifier = shellId;
  geo.bones = inflateBones(geo.bones);
  return { format_version: source.formatVersion, "minecraft:geometry": [geo] };
}

// ---- クライアントエンティティ ----

/** "1.17.10" → 比べられる数。無いときは 0（古いワールド用の定義）。 */
function engineVersionRank(version) {
  if (!version) return 0;
  return version.split(".").reduce((rank, part) => rank * 1000 + Number(part), 0);
}

/**
 * 同じ識別子の定義が何個もある（例: creeper.entity.json と creeper.v1.0.entity.json）。
 * ゲームは min_engine_version がいちばん新しいものを使うので、それを選ぶ。
 */
function loadClientEntities() {
  const result = new Map(); // 識別子 → { file, json, rank }
  for (const file of jsonFiles(path.join(samplesDir, "resource_pack/entity"))) {
    const json = readJsonc(file);
    const desc = json["minecraft:client_entity"]?.description;
    if (!desc?.identifier) continue;
    const rank = engineVersionRank(desc.min_engine_version);
    const current = result.get(desc.identifier);
    if (!current || rank > current.rank) result.set(desc.identifier, { file, json, rank });
  }
  return result;
}

function shortName(id) {
  return id.replace(/^minecraft:/, "");
}

function renderControllerName(style, baby) {
  return `controller.render.mobhl_${style.name}${baby ? "_baby" : ""}`;
}

function addHighlight(json, id, hasBaby) {
  const desc = json["minecraft:client_entity"].description;
  const name = shortName(id);
  desc.materials = { ...desc.materials };
  desc.textures = { ...desc.textures };
  for (const style of STYLES) {
    desc.materials[`mobhl_${style.name}`] = style.material;
    desc.textures[`mobhl_${style.name}`] = `textures/mobhl/${style.texture}`;
  }
  desc.geometry = { ...desc.geometry, mobhl_shell: `geometry.mobhl.${name}` };
  if (hasBaby) desc.geometry.mobhl_shell_baby = `geometry.mobhl.${name}.baby`;

  desc.scripts = { ...desc.scripts };
  desc.scripts.initialize = [
    ...(desc.scripts.initialize ?? []),
    `${STYLE_VARIABLE} = math.random_integer(0, ${STYLES.length - 1});`,
  ];
  desc.render_controllers = [
    ...(desc.render_controllers ?? []),
    ...STYLES.map((style, index) => ({
      [renderControllerName(style, hasBaby)]:
        `${STYLE_VARIABLE} == ${index} && query.distance_from_camera < ${MAX_DISTANCE}`,
    })),
  ];
}

function makeRenderControllers() {
  const controllers = {};
  for (const style of STYLES) {
    for (const baby of [false, true]) {
      controllers[renderControllerName(style, baby)] = {
        geometry: baby
          ? "query.is_baby ? Geometry.mobhl_shell_baby : Geometry.mobhl_shell"
          : "Geometry.mobhl_shell",
        materials: [{ "*": `Material.mobhl_${style.name}` }],
        textures: [`Texture.mobhl_${style.name}`],
      };
    }
  }
  return { format_version: "1.8.0", render_controllers: controllers };
}

// ---- 書き出し ----

function writeJson(relativePath, value) {
  const file = path.join(packDir, relativePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

function main() {
  // 前回生成したものを消す（手で書いた manifest.json、materials、textures は残す）。
  for (const dir of ["entity", "models", "render_controllers"]) {
    fs.rmSync(path.join(packDir, dir), { recursive: true, force: true });
  }

  const monsters = findMonsters();
  const geometries = loadGeometries();
  const clients = loadClientEntities();
  const done = [];
  const skipped = [];

  for (const id of monsters) {
    const client = clients.get(id);
    if (!client) {
      skipped.push(`${id}: クライアントエンティティが無い`);
      continue;
    }
    const json = structuredClone(client.json);
    const geoMap = json["minecraft:client_entity"].description.geometry ?? {};
    const mainKey = "default" in geoMap ? "default" : Object.keys(geoMap)[0];
    const mainGeo = geometries.get(geoMap[mainKey]);
    if (!mainGeo) {
      skipped.push(`${id}: 形 ${geoMap[mainKey]} が見つからない`);
      continue;
    }
    const babyGeo = "baby" in geoMap ? geometries.get(geoMap.baby) : undefined;
    const name = shortName(id);

    writeJson(`models/entity/mobhl_${name}.geo.json`, makeShellGeometry(mainGeo, `geometry.mobhl.${name}`));
    if (babyGeo) {
      writeJson(
        `models/entity/mobhl_${name}_baby.geo.json`,
        makeShellGeometry(babyGeo, `geometry.mobhl.${name}.baby`),
      );
    }
    addHighlight(json, id, Boolean(babyGeo));
    writeJson(`entity/${path.basename(client.file)}`, json);
    done.push(`${id}（形 ${geoMap[mainKey]}${babyGeo ? "、子どもの形あり" : ""}）`);
  }

  writeJson("render_controllers/mobhl.render_controllers.json", makeRenderControllers());

  console.log(`作った: ${done.length}`);
  for (const line of done) console.log(`  ${line}`);
  if (skipped.length > 0) {
    console.log(`飛ばした: ${skipped.length}`);
    for (const line of skipped) console.log(`  ${line}`);
  }
}

main();
