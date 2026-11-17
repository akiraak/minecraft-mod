# モンスターの強調表示: 調査

- 作成: 2026-11-16 PST
- 状態: 資料での調査は済んだ。ゲームでの試しはまだ。下の「次にやること」を利用者と決める
- 親のタスク: クリーパーの接近を知らせる（[creeper-alert.md](creeper-alert.md)）

## 目的・背景

文字や音だけでなく、モンスターそのものを目立たせたい（2026-11-16、利用者の希望。例: アウトラインを描く）。Realms で動くことが条件（ベータ API と `@minecraft/server-net` は使えない）。

## 調べ方

- `@minecraft/server` 2.11.0 の型定義（`index.d.ts`）、`@minecraft/vanilla-data` 1.26.60 の効果の一覧
- npm の `@minecraft/debug-utilities` の版
- Mojang の `bedrock-samples` v1.26.60.5（バニラのクリーパーの描画の定義）
- Bedrock Wiki（マテリアルの一覧、光るテクスチャ）
- Microsoft Learn の Molang クエリのページ（GitHub の `MicrosoftDocs/minecraft-creator`）
- 利用者の PC に入っているリソースパック

## 分かったこと

### 使えないもの

- **発光（Glowing）の効果**: Java 版にある、壁越しに輪郭が光る効果は統合版にない。`@minecraft/vanilla-data` の効果の一覧（38 種類）に入っていない
- **`@minecraft/debug-utilities`**（線や箱を描く API）: npm にはベータ版（`1.0.0-beta.…`）しかない。Realms ではベータ版が使えない
- **スクリプトでの名札（`entity.nameTag`）**: 頭の上に文字は出せるが、Realm のみんなにも見える。名前を付けたモブは消えなくなる（デスポーンしない）おそれがある。どちらもゲームでは確かめていない。勧めない

### 使えそうなもの

統合版で「どう描くか」を変えられるのは、リソースパックでエンティティの描画の定義（クライアントエンティティ、レンダーコントローラー、マテリアル）を書き換えるやり方。リソースパックは Realm でも使える（Info HUD で実績あり）。

**A. 光る殻をかぶせる**（いちばん確実）

- バニラのクリーパーは、帯電したときに「少し大きい同じ形（`geometry.creeper.charged.v1.8`）」を本体に重ねて、光る模様を描いている（`controller.render.creeper_armor`、条件は `query.is_powered`）。同じ仕組みで、別の色の殻を重ねられる
- 殻を出す条件は Molang で書ける。`query.distance_from_camera`（カメラからの距離）を使えば、スクリプトなしで「自分から 16 ブロック以内のときだけ光る」にできる。距離は見ている人ごとに計算される
- `query.is_ignited`（点火しているか）で、爆発しかけているときだけ色を変えることもできる
- 光らせるのは、暗くても明るく見えるマテリアル（`entity_emissive_alpha`、`charged_creeper` など）
- 弱点: 壁の向こうは見えない。暗い洞窟では目立つ

**B. アウトライン（輪郭線）**（試してみないと分からない）

- A の殻を、表の面を描かず裏の面だけ描くようにすると、本体のふちだけがはみ出して輪郭線に見える（3D のゲームでよく使う方法）
- Bedrock Wiki には、バニラの `beacon_beam_transparent` が「表の面を描かないように見える」とある。ただし Wiki 自身が「信用しすぎないこと」と書いていて、ゲームで確かめるしかない

**C. 壁越しに見せる**（できるか分からない）

- 自作のマテリアルで、奥行きの判定（`depthFunc`）を「常に描く」にすれば、壁の向こうでも描かれるはず
- ただし、いまの描画エンジン（RenderDragon）では自作のマテリアルがうまく動かないことがあると Wiki にある。試す価値はあるが、だめでもおかしくない

**D. スクリプトでパーティクルを出す**（確実だが、地味）

- `player.spawnParticle` で、クリーパーの頭の上に粒を出す。自分にしか見えない
- 見えることを確かめた粒がある（`minecraft:endrod`、`minecraft:villager_happy`）。壁の向こうは見えない
- リソースパックでモブごとに定義を書き換えなくてよいので、いろいろなモンスターに広げやすい

### 共通の注意

- A〜C は、バニラのクリーパーの描画の定義（`entity/creeper.entity.json`）を、まるごと自分のパックの中身に置き換えることになる。ゲームが更新されてバニラの定義が変わると、ずれるおそれがある。`bedrock-samples` の版に合わせて写す
- 利用者の PC に入っているリソースパック（Faithful、RTX のものなど）は、クリーパーのテクスチャを変えているだけで、描画の定義は変えていない。テクスチャは同じ場所を指すので、ぶつからない見込み
- モンスターの種類ごとに定義を書き換える必要がある。まずクリーパーだけで試す

### クリーパー以外に使えるか（2026-11-16、利用者の質問）

- A〜C はどのモンスターにも使える。描画の定義はモンスターごとにあり（`bedrock-samples` の `resource_pack/entity/` に 180 個）、どれも同じ形で書き換えられる
- クリーパーの帯電の殻（`geometry.creeper.charged.v1.8`）は、本体と同じ形の各部品に `"inflate": 2.0`（ひと回り膨らませる指定）を付けただけのもの（`models/entity/creeper.geo.json` で確認）。ほかのモンスターも、形の定義（`zombie.geo.json`、`skeleton.geo.json`、`spider.geo.json` など）を写して `inflate` を付ければ殻が作れる
- 手間はクリーパーより増える。モンスターごとに、描画の定義・形・殻の色の 3 つを足す。ゾンビの子ども、村人ゾンビのように、形が何種類もあるモンスターもある
- D（パーティクル）は、スクリプトで `families: ["monster"]` と指定すれば、全部のモンスターにまとめて使える（`getEntities` の条件に `families` があることを型定義で確認）。種類ごとの手間はない

## 次にやること（案）

おすすめは、**A をクリーパーで試す**こと。一番確実で、B は A の殻のマテリアルを変えるだけで試せる。

1. Info HUD のリソースパックに、クリーパーの殻（16 ブロック以内で緑に光る、点火したら赤）を足して配置する
2. 利用者に、クリエイティブのワールドでクリーパーを出して、「近づくとクリーパーが光るか」だけを見てもらう
3. 光ったら、B（輪郭線にできるか）と C（壁越し）を、それぞれ 1 つずつ試す

## 影響範囲（試すとき）

- `addons/info-hud/resource_pack/` に `entity/creeper.entity.json`、`render_controllers/`、`textures/entity/`（殻の色）を足す
- ビヘイビアパックは変えない
- 両パックの版を上げる

## 実装: 3 つの方法を全部のモンスターに付けて、比べる（2026-11-16、利用者の指示）

利用者の指示: 「全てのモンスターで光殻・輪郭線・壁越しをランダムで表示して。その中から選ぶ」

### 方針

- 試し用の別のアドオン `addons/mob-highlight/`（リソースパックだけ）にする。Info HUD とは分け、ローカルのワールドでだけ有効にする。選んだ方法が決まったら、Info HUD に入れるか別にするかを決め直す
- 対象: バニラのビヘイビアの定義で `type_family` に `monster` を持つエンティティ。ボス（エンダードラゴン、ウィザー）は除く
- モンスター 1 匹ごとに、見た目の側（クライアント）で 0〜2 の乱数を 1 回引き（`initialize` で `math.random_integer`）、方法を決める。方法ごとに色を変えて、見分けられるようにする
  - 0: 光る殻（緑）。バニラの `charged_creeper` マテリアル（帯電クリーパーと同じ、半透明で光る）
  - 1: 輪郭線（黄）。自作のマテリアル。`entity_emissive_alpha` に `InvertCulling`（裏の面だけ描く）
  - 2: 壁越し（赤）。自作のマテリアル。`entity_alphablend` に光る指定と `DisableDepthTest`（奥行きを無視して描く）
- 出すのは、カメラから 16 ブロック以内のとき（`query.distance_from_camera`）
- 殻の形は、バニラの形の定義を写し、すべての部品に `inflate`（膨らませる量）を足して作る。部品の名前はそのままにして、本体の動き（アニメーション）に付いてくるようにする。子どもの形（`baby`）があるモンスターは、子どもの殻も作る
- 手で写すと数が多いので、生成スクリプト `addons/mob-highlight/generate.mjs`（Node）で、`bedrock-samples` から作る。生成したファイルもリポジトリに入れる
- `tools/deploy.sh` は、ビヘイビアパックの無いアドオンも配置できるように直す

### 心配なこと

- 自作のマテリアルが、いまの描画エンジンで読まれるか分からない（輪郭線と壁越し）。だめなら、その色のモンスターに何も付かないか、見た目が崩れる
- バニラの描画の定義をまるごと置き換えるので、ゲームの版（1.26.63）と `bedrock-samples`（v1.26.60.5）の差で見た目がずれるおそれがある

### テスト方針

- 生成したファイルが JSON として読めること、どのモンスターも殻の形が見つかることを、生成スクリプトで確かめる
- ゲームでは、利用者にクリエイティブのワールドでモンスターを何匹か出してもらい、緑・黄・赤のどれが見やすいかを選んでもらう（見るのはこれ 1 つ）

### Step

- Step 1: 生成スクリプトとパックを作り、配置する
- Step 2: 利用者にゲームで見てもらい、方法を選んでもらう

## 経過

- 2026-11-16: `generate.mjs` で、`bedrock-samples` v1.26.60.5 から 38 種類のモンスターの定義を作り、開発用フォルダへ配置した（Mob Highlight Test 0.1.0）
  - 対象（`type_family` に `monster` を持つもの。ボス 2 体は除く）: blaze, bogged, breeze, cave_spider, creaking, creeper, drowned, elder_guardian, enderman, endermite, evocation_illager, ghast, guardian, husk, magma_cube, parched, phantom, piglin, piglin_brute, pillager, ravager, shulker, silverfish, skeleton, slime, spider, stray, vex, vindicator, warden, witch, wither_skeleton, zoglin, zombie, zombie_nautilus, zombie_pigman, zombie_villager, zombie_villager_v2
  - 子どもの形の殻もあるもの: drowned, husk, piglin, zoglin, zombie, zombie_pigman, zombie_villager_v2
  - 同じモンスターの描画の定義が複数ある（例: `creeper.entity.json` と `creeper.v1.0.entity.json`）。ゲームは `min_engine_version` がいちばん新しいものを使うので、それを写した
  - 輪郭線と壁越しのマテリアルは `resource_pack/materials/entity.material`。利用者の PC のパック（bedrock-ui-plus など）で、同じ書き方（`名前:元のマテリアル`、`+states`）が使われていた
- ゲームではまだ見ていない
