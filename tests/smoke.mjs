import {zipSync,strToU8,unzipSync,strFromU8} from "fflate";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preview } from "vite";
const quick = process.argv.includes("--quick");
const started = performance.now();
const chrome = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const server = await preview({
  base: "./",
  preview: { host: "127.0.0.1", port: 4183 },
});
const url = server.resolvedUrls.local[0];
const dir = await mkdtemp(join(tmpdir(), "tini-test-"));
async function checkPlanner(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 910 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", msg => {
    if (msg.text().includes("THREE.WebGLProgram: Shader Error")) errors.push(msg.text());
  });
  page.setDefaultTimeout(7500);
  await page.goto(url);
  const click = (label) =>
    page.getByText(label, { exact: true }).first().click();
  async function sidebar(label) {
    const side=page.locator("aside");
    const link=side.getByRole("button",{name:label,exact:true});
    if(!await link.isVisible()){
      const section=label==="Sonnenschutz"?"Licht & Schatten":"Haus & Grundstück";
      await side.getByRole("button",{name:section,exact:true}).click();
    }
    await link.click();
  }
  async function startPlan(template){
    await click("Neues Projekt");
    await page.locator("dialog .starts").getByText(template,{exact:true}).click();
  }
  async function createPlan(){
    await page.locator("dialog").getByText("Weiter",{exact:true}).click();
    await page.locator("dialog").getByText("Projekt erstellen",{exact:true}).click();
  }
  async function plans(tab=page) {
    await tab.locator('[aria-label="Lokal gespeichert"]').waitFor({state:"attached"});
    return tab.evaluate(()=>new Promise((resolve,reject)=>{
      const req=indexedDB.open("tini-projects");
      req.onsuccess=()=>{
        const db=req.result;
        const tx=db.transaction(["state","projects"]);
        const rows=tx.objectStore("projects").getAll(),index=tx.objectStore("state").get("index");
        tx.oncomplete=()=>{
          db.close();
          const list=index.result.ids.map(id=>rows.result.find(p=>p.id===id)).filter(p=>!p.trashed);
          resolve(JSON.parse(JSON.stringify(list.map(p=>p.plan))));
        };
        tx.onabort=()=>reject(tx.error);
      };
    }));
  }
  async function migrate(plan,legacy=false){
    await page.evaluate(({plan,legacy})=>new Promise(resolve=>{
      const req=indexedDB.open("tini-projects");
      req.onsuccess=()=>{
        const db=req.result;
        const tx=db.transaction(["state","projects"],"readwrite");
        tx.objectStore("projects").clear();tx.objectStore("state").clear();
        tx.oncomplete=()=>{db.close();resolve(true)};
      };
      localStorage["tini-1"]=JSON.stringify([plan]);
      localStorage["tini-active"]="0";
      if(legacy)localStorage.removeItem("tini-garden-v3");
      else localStorage["tini-garden-v3"]="1";
    }),{plan,legacy});
    await page.reload();
    await page.locator(".project").waitFor();
  }
  const pt = async (x, y) =>
    page.locator(".plan").evaluate(
      (el, [x, y]) => {
        const p = new DOMPoint(x, y).matrixTransform(el.getScreenCTM());
        return [p.x, p.y];
      },
      [x, y],
    );
  await page.locator(".plan").waitFor();
  const [base] = await plans();
  assert.equal(base.name, "Garten V3");
  const scope=page.getByRole("group",{name:"Planausschnitt"});
  const whole=scope.getByRole("button",{name:"Grundstück"});
  const house=scope.getByRole("button",{name:"Haupthaus"});
  assert.equal(await whole.getAttribute("aria-pressed"),"true");
  const plotBox=await page.locator(".plan").getAttribute("viewBox");
  await house.click();
  const houseBox=await page.locator(".plan").getAttribute("viewBox");
  assert.ok(+houseBox.split(" ")[2]<+plotBox.split(" ")[2]);
  assert.equal(await page.locator(".plan [data-site]").count(),0);
  await page.getByTitle("Vergrößern",{exact:true}).click();
  await page.getByTitle("Einpassen").click();
  assert.equal(await page.locator(".plan").getAttribute("viewBox"),houseBox);
  const roomSummary=page.locator(".roomlist summary");
  assert.ok(await roomSummary.isVisible());
  assert.equal(await page.locator(".roomlist").evaluate(el=>el.open),false);
  assert.ok(await page.locator(".banner").isVisible());
  assert.doesNotMatch(await page.locator("aside").innerText(),/SH 105|ScanHaus|Bungalow/);
  assert.equal(await page.locator(".plan [data-hit^='rooms '] text").count(), 22);
  assert.equal(base.electrical.filter(pt => pt.kind === "WLAN-Access-Point").length, 2);
  await click("WLAN-Planung");
  const wifi = page.locator(".radioPlan");
  assert.equal(await wifi.locator("[data-ap]").count(), 2);
  await wifi.getByText("6 GHz", {exact:true}).click();
  await wifi.getByLabel("Geräteprofil").selectOption("UniFi U6 Pro");
  assert.ok(await wifi.getByText(/sendet nicht/).isVisible());
  await wifi.getByLabel("Geräteprofil").selectOption("FRITZ!Box 5690 Pro");
  await wifi.getByLabel("Wandmaterial").selectOption("Beton");
  await wifi.getByText("Garten",{exact:true}).click();
  await wifi.getByText("WLAN übernehmen").click();
  const [wireless] = await plans();
  assert.equal(wireless.band,6);
  assert.equal(wireless.walls[0].material,"Beton");
  assert.equal(wireless.electrical.find(pt=>pt.kind==="WLAN-Access-Point").height,100);
  await page.getByTitle("Rückgängig").click();
  await click("WLAN-Planung");
  await wifi.getByText("3 AP",{exact:true}).click();
  await wifi.getByText("Positionen vorschlagen").click();
  assert.equal(await wifi.locator("[data-ap]").count(), 3);
  await wifi.getByTitle("Zurück",{exact:true}).click();
  assert.deepEqual((await plans())[0],base);
  const lamps = base.electrical.length;
  const lights = base.electrical.filter(pt => pt.kind === "Deckenleuchte");
  assert.equal(lights.length, 18);
  assert.equal(lights.filter(pt => pt.x < 471 && pt.y > 580).length, 3);
  assert.equal(lights.filter(pt => pt.x > 471 && pt.x < 683 && pt.y > 494).length, 2);
  assert.equal(base.electrical.filter(pt=>pt.frame?.modules.includes("Steckdose")).length,26);
  const stations=base.electrical.filter(pt=>pt.links?.length);
  assert.equal(stations.length,17);
  const linkedTo=id=>stations.filter(pt=>pt.links.some(l=>l.target===id));
  for(const light of lights)assert.ok(light.uid && linkedTo(light.uid).length);
  const shaded=base.openings.filter(o=>!o.door||o.style==="Doppeltür");
  assert.equal(shaded.length,12);
  for(const o of shaded)assert.equal(linkedTo(o.uid).length,1);
  assert.equal(linkedTo(0).length,1);
  assert.equal(linkedTo(lights.find(pt=>pt.x===988).uid).length,3);
  assert.equal(linkedTo(lights.find(pt=>pt.x===680).uid).length,4);
  // Try the hallway button, then turn the same group off from the front door.
  const operateStation=async(x,y,channel)=>{
    await page.mouse.click(...await pt(x,y));
    if(channel)await page.getByLabel("Schalter wählen").selectOption(channel);
    await page.locator(".connections button").click();
    return (await plans())[0].electrical.filter(pt=>pt.on).map(pt=>pt.x);
  };
  assert.deepEqual(await operateStation(581,350),[680,946,1212]);
  assert.deepEqual(await operateStation(835,800,"1-Taster"),[]);
  assert.deepEqual(await operateStation(324,800,"0-Lichtschalter"),[123,235,362]);
  assert.deepEqual(await operateStation(548,307,"1-Lichtschalter"),[]);
  assert.deepEqual(await operateStation(548,307,"0-DoppelschalterA"),[282]);
  assert.deepEqual(await operateStation(32,332,"0-DoppelschalterA"),[]);
  await click("Auswahl");
  assert.deepEqual((await plans())[0],base);
  assert.equal(base.electrical.filter(pt => pt.kind === "Außensteckdose" && pt.x === 0).length, 2);
  assert.deepEqual(base.openings.filter(o => o.frosted).map(o=>o.at), [947,1206]);
  assert.ok(base.electrical.some(pt => pt.frame?.modules.includes("TV-Dose")));
  assert.equal(base.items.find(tv => tv.kind === "Flachbildfernseher").x, 527);
  assert.equal(base.deck.width, 832);
  await sidebar("Lageplan bearbeiten");
  await page.getByLabel("Norden im Lageplan").press("ArrowRight");
  await page.locator(".plotControls [title=Zurück]").click();
  assert.equal((await plans())[0].north, base.north);
  await sidebar("Lageplan bearbeiten");
  await click("Neu zeichnen");
  for (const [x,y] of [[-10,-17],[10,-17],[10,15],[-10,17]]) {
    const coords = await page.locator(".parcel").evaluate((el,[x,y])=>{
      const q = new DOMPoint(x,y).matrixTransform(el.getScreenCTM());
      return [q.x,q.y];
    },[x,y]);
    await page.mouse.click(...coords);
  }
  await click("Umriss schließen");
  const houseX = page.getByLabel("Haus X", { exact:true });
  await houseX.fill("1.5");
  await houseX.press("Enter");
  await click("Lageplan übernehmen");
  const [shaped] = await plans();
  assert.equal(shaped.boundary.length,4);
  assert.equal(shaped.side,-1.5);
  assert.deepEqual(shaped.walls,base.walls);
  await sidebar("Lageplan bearbeiten");
  const annexTools=page.locator(".annexTools");
  await annexTools.getByRole("button",{name:"Garage",exact:true}).click();
  const storage=annexTools.getByLabel("HWR 2 / Schuppen (m)");
  assert.equal(await storage.inputValue(),"3");
  await storage.fill("2.5");
  await storage.press("Enter");
  await annexTools.getByRole("button",{name:"Fertig",exact:true}).click();
  await annexTools.getByRole("button",{name:"Schuppen",exact:true}).click();
  await click("Lageplan übernehmen");
  const [withGarage]=await plans();
  assert.deepEqual(withGarage.annexes.map(b=>[b.kind,b.width,b.depth,b.storage]),[
    ["Garage",4,9,2.5],["Schuppen",3,3,0]
  ]);
  assert.deepEqual(withGarage.walls,base.walls);
  assert.equal(await whole.getAttribute("aria-pressed"),"true");
  const buildings=page.locator(".plan [data-annex]");
  assert.equal(await buildings.count(),2);
  const garage=withGarage.annexes[0].building;
  assert.equal(garage.walls.length,5);
  assert.equal(garage.openings[0].style,"Sektionaltor");
  assert.equal(garage.items[0].kind,"Kombi");
  assert.equal(await buildings.first().getByText("HWR 2",{exact:true}).count(),1);
  assert.ok(await page.locator(".plan").evaluate(el=>{
    const f=el.getBoundingClientRect();
    return [...el.querySelectorAll("[data-annex],[data-boundary]")].every(node=>{
      const r=node.getBoundingClientRect();
      return r.left>=f.left&&r.top>=f.top&&r.right<=f.right&&r.bottom<=f.bottom;
    });
  }));
  await house.click();
  assert.equal(await buildings.count(),0);
  await whole.click();
  await buildings.first().locator(":scope > polygon").click();
  assert.equal(await page.getByLabel("Gebäude bearbeiten").inputValue(),"0");
  await page.locator('.plan [data-hit="openings 0"] g rect').first().click();
  await page.getByLabel("Türart").selectOption("Rolltor");
  assert.equal((await plans())[0].annexes[0].building.openings[0].style,"Rolltor");
  assert.deepEqual((await plans())[0].openings,base.openings);
  await page.getByTitle("Rückgängig").click();
  await click("WLAN-Planung");
  await page.locator(".radioMap").getByRole("button",{name:"Garten",exact:true}).click();
  assert.ok(await page.locator(".radioMap polygon").count()>=3);
  await page.locator(".radioMenu").getByTitle("Zurück",{exact:true}).click();
  // Garage and shed lights both have local ID 1. Only linked devices should change.
  await page.mouse.click(...await pt(384,415));
  await page.locator(".targets label").filter({hasText:"Schuppen · Deckenleuchte"}).first().click();
  const linkedGarage=(await plans())[0].annexes[0].building;
  assert.equal(linkedGarage.electrical[2].links[1].building,withGarage.annexes[1].building.buildingId);
  await page.locator(".connections button").click();
  const siteSwitched=(await plans())[0];
  assert.equal(siteSwitched.annexes[0].building.electrical[0].on,false);
  assert.equal(siteSwitched.annexes[1].building.electrical[0].on,false);
  assert.deepEqual(siteSwitched.electrical,base.electrical);
  await page.getByTitle("Rückgängig").click();
  await page.getByTitle("Rückgängig").click();
  await house.click();
  await page.getByTitle("Rückgängig").click();
  assert.equal((await plans())[0].annexes,undefined);
  await page.getByTitle("Rückgängig").click();
  const passage = base.openings.filter(o => o.door && o.w === 90 &&
    base.walls[o.wall].x + o.at === 1115);
  assert.deepEqual(passage.map(o => base.walls[o.wall].y), [344, 494]);
  assert.deepEqual(passage.map(o => !!o.hingeRight), [true, false]);
  assert.ok(base.openings.some(o => o.wall === 5 && o.at === 699 && !o.hingeRight));
  assert.ok(base.openings.some(o => o.wall === 15 && !o.hingeRight));
  assert.ok(base.openings.some(o => o.wall === 11 && o.flip && o.hingeRight && o.w === 84));
  assert.equal(await page.getByTitle("Prüfen").count(),0);
  await click("Auswahl");
  assert.equal(base.labels.find(l => l.name === "Ankleide").x <
    base.labels.find(l => l.name === "Schlafzimmer").x, true);
  await page.getByTitle("Darstellung").click();
  const names = page.locator(".plan text").filter({ hasText: "Wohnen" });
  const furniture = page.locator('.plan [data-hit^="items "]');
  const terraceLabel=page.locator(".plan [data-deck] text");
  assert.deepEqual(await terraceLabel.allTextContents(),["Terrasse","33,28 m²"]);
  const outerDims=page.getByLabel("Maße",{exact:true});
  await outerDims.uncheck();
  assert.deepEqual(await terraceLabel.allTextContents(),["Terrasse","33,28 m²"]);
  await page.getByLabel("Innenmaße").check();
  assert.deepEqual(await terraceLabel.allTextContents(),["Terrasse","33,28 m²","8,32 × 4,00 m"]);
  await page.getByLabel("Raumnamen").uncheck();
  assert.deepEqual(await terraceLabel.allTextContents(),["8,32 × 4,00 m"]);
  await page.getByLabel("Innenmaße").uncheck();
  await outerDims.check();
  assert.equal(await terraceLabel.count(),0);
  assert.equal(await names.count(), 0);
  assert.equal(await furniture.count(), base.items.length);
  await page.getByLabel("Raumnamen").check();
  await page.getByLabel("Möbel", { exact: true }).uncheck();
  assert.equal(await names.count(), 1);
  assert.equal(await furniture.count(), 0);
  await page.getByLabel("Möbel", { exact: true }).check();
  await page.getByTitle("Darstellung").click();
  if (quick) {
    assert.deepEqual(errors, []);
    return;
  }
  assert.equal(await page.locator('.plan [data-hit="walls 4"] path').first().getAttribute("stroke-linecap"), "square");
  // The paneled TV wall, its corner, and its devices move as a unit.
  await page.mouse.click(...await pt(554,70));
  await click("Wandansicht");
  const elevation=page.locator(".elevation");
  assert.ok(await elevation.locator(".wallReadout").innerText().then(s=>s.includes("45 cm")));
  const wallA=elevation.getByRole("button",{name:"Seite A",exact:true});
  const wallB=elevation.getByRole("button",{name:"Seite B",exact:true});
  assert.equal(await wallA.getAttribute("aria-pressed"),"true");
  await wallB.click();
  assert.equal(await wallA.getAttribute("aria-pressed"),"false");
  assert.equal(await wallB.getAttribute("aria-pressed"),"true");
  assert.equal(await elevation.getByTitle("Zurück",{exact:true}).count(),0);
  await click("Zurück zum Plan");
  await page.keyboard.press("Shift+ArrowRight");
  const [displaced]=await plans();
  assert.equal(displaced.walls[4].x,564);
  assert.equal(displaced.walls[5].x,564);
  assert.equal(displaced.electrical[25].x,558);
  assert.equal(displaced.items[19].x,base.items[19].x+10);
  await page.keyboard.press("Control+z");
  assert.deepEqual((await plans())[0],base);
  await click("Wand");
  await page.mouse.click(...(await pt(400, 344)));
  await page.mouse.click(...(await pt(545, 337)));
  assert.deepEqual((await plans())[0].walls.at(-1).end, { x: 554, y: 344 });
  await page.getByTitle("Rückgängig").click();
  await click("Wand");
  await page.mouse.click(...(await pt(159, 16)));
  await page.mouse.click(...(await pt(159, 450)));
  assert.equal((await plans())[0].walls.length, base.walls.length + 1);
  const wallLength=page.getByLabel("Länge (cm)",{exact:true});
  await wallLength.fill("310");
  await wallLength.press("Enter");
  const wall=(await plans())[0].walls.at(-1);
  assert.ok(Math.abs(Math.hypot(wall.x-wall.end.x,wall.y-wall.end.y)-310)<.01);
  await page.getByLabel(/Winkel sperren/).check();
  assert.equal((await plans())[0].walls.at(-1).locked,true);
  await page.getByTitle("Rückgängig").click();
  await page.getByTitle("Rückgängig").click();
  await page.getByTitle("Rückgängig").click();
  assert.deepEqual((await plans())[0], base);
  const deck = page.locator(".plan [data-deck]");
  await deck.click();
  const widthField = page.getByLabel("Breite (cm)", { exact:true });
  await widthField.fill("320");
  await widthField.press("Enter");
  const depth = page.getByLabel("Tiefe (cm)");
  await depth.fill("240");
  await depth.press("Enter");
  await page.getByLabel("Hausseite").selectOption("2");
  assert.equal((await plans())[0].deck.side, 2);
  assert.equal((await plans())[0].deck.depth, 240);
  await page.getByLabel("Hausseite").selectOption("3");
  const deckCheck = page.getByLabel("Holzterrasse anzeigen");
  await deckCheck.uncheck();
  assert.equal(await deck.count(), 0);
  await deckCheck.check();
  await page.mouse.move(...(await pt(-90, 140)));
  await page.mouse.down();
  await page.mouse.move(...(await pt(-90, 200)), { steps: 4 });
  await page.mouse.up();
  assert.ok((await plans())[0].deck.offset > 40);
  await page.mouse.click(...(await pt(16, 433)));
  assert.equal(await page.getByLabel("Rahmenfarbe",{exact:true}).inputValue(),"Weiß");
  await click("Geschlossen");
  assert.ok((await plans())[0].openings.find(o => o.at === 433).blindClosed);
  assert.equal(await page.getByRole("button",{name:"Geschlossen",exact:true}).getAttribute("aria-pressed"),"true");
  await click("Offen");
  assert.equal(await page.getByRole("button",{name:"Offen",exact:true}).getAttribute("aria-pressed"),"true");
  await page.mouse.click(...(await pt(676, 16)));
  await page.getByLabel("Sonnenschutz", { exact: true }).selectOption("ZIP-Screen");
  await click("Geschlossen");
  const shade = (await plans())[0].openings.find(o => o.at === 676);
  assert.ok(shade.blindClosed && shade.blind === "ZIP-Screen");
  assert.equal(await page.getByLabel("Verglasung").inputValue(), "Klarglas");
  await page.getByLabel("Verglasung").selectOption("Milchglas");
  assert.ok((await plans())[0].openings.find(o => o.at === 676).frosted);
  await page.getByLabel("Fensterart").selectOption("Einflügelig");
  await page.getByLabel("Öffnungsrichtung").selectOption("1");
  await page.getByLabel("Anschlag").selectOption("1");
  const window = (await plans())[0].openings.find(o => o.at === 676);
  assert.ok(window.flip && window.hingeRight);
  await page.mouse.click(...(await pt(760, 816)));
  await page.getByLabel("Öffnungsrichtung").selectOption("0");
  await page.getByLabel("Anschlag").selectOption("1");
  assert.equal(await page.getByLabel("Türart").locator("option:checked").innerText(), "Haustür");
  assert.equal(await page.getByLabel("Türfarbe").inputValue(), "Anthrazit");
  await page.getByLabel("Türfarbe").selectOption("Salbeigrün");
  const entrance = (await plans())[0].openings.find(o => o.at === 760);
  assert.equal(entrance.finish, "Salbeigrün");
  assert.ok(!entrance.flip && entrance.hingeRight);
  await click("Möbel");
  await page.locator("button.list").filter({ hasText: "Sofa" }).click();
  await page.mouse.click(...(await pt(240, 360)));
  assert.equal((await plans())[0].items.length, base.items.length + 1);
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  assert.equal((await plans())[0].items.length,base.items.length+2);
  await page.keyboard.press("Control+d");
  assert.equal((await plans())[0].items.length,base.items.length+3);
  for(let j=0;j<3;j++)await page.getByTitle("Rückgängig").click();
  await click("Tür");
  await page.mouse.click(...await pt(16,650));
  assert.ok(await page.getByLabel("Türart").isVisible());
  await click("Löschen");
  await click("Fenster");
  await page.mouse.click(...(await pt(16, 650)));
  assert.equal((await plans())[0].openings.length, base.openings.length + 1);
  assert.ok(await page.getByLabel("Fensterart").isVisible());
  await click("Auswahl");
  await roomSummary.click();
  assert.ok(await page.locator(".roomlist button").first().isVisible());
  await page.locator(".roomlist button").first().click();
  await click("Nussbaum");
  assert.equal((await plans())[0].labels[0].floor, 2);
  await page.getByTitle("Darstellung").click();
  await page.getByLabel("Innenmaße").check();
  assert.ok(await page.locator(".plan text").filter({ hasText: "×" }).count() >= 10);
  await page.getByTitle("Darstellung").click();
  for (const [kind, x] of [["Steckdose", 210], ["Netzwerkdose", 310]]) {
    await click("Elektro");
    await page.locator(".device").filter({ hasText: new RegExp("^" + kind) }).first().click();
    await page.mouse.click(...(await pt(x, 100)));
    const center = page.getByLabel("Höhe (cm)", { exact: true });
    assert.equal(await center.inputValue(), "30");
    await center.fill("115");
    await center.press("Enter");
    await page.getByText("An Wand setzen", { exact: true }).click();
    const current = page.getByLabel("Ampere je Phase");
    if (kind === "Steckdose") {
      await page.getByText("Stromstärke · optional").click();
      await current.fill("10");
      await current.press("Enter");
      await page.getByLabel("Phasen", { exact: true }).selectOption("1");
      assert.equal((await plans())[0].electrical.at(-1).amps, 10);
      assert.equal((await plans())[0].electrical.at(-1).phases, 1);
    } else assert.equal(await current.count(), 0);
    await page.getByLabel("Notiz").fill("Büro");
    await page.getByLabel("Notiz").press("Enter");
  }
  await click("Weitere platzieren");
  await page.mouse.click(...(await pt(32, 335)));
  const repeated = (await plans())[0].electrical.at(-1);
  assert.equal(repeated.height, 115);
  assert.equal(repeated.x, 32);
  await page.getByTitle("Rückgängig").click();
  const points = page.locator('[data-hit^="electrical "]');
  assert.equal(await points.count(), lamps+2);
  await page.getByTitle("Darstellung").click();
  await page.getByLabel("Elektroplan", { exact: true }).uncheck();
  assert.equal(await points.count(),lights.length);
  await page.getByLabel("Leuchten",{exact:true}).uncheck();
  assert.equal(await points.count(),0);
  await page.getByLabel("Leuchten",{exact:true}).check();
  await page.getByLabel("Elektroplan", { exact: true }).check();
  await page.getByTitle("Darstellung").click();
  await click("Elektro");
  await page.locator(".device").filter({ hasText: "Kombirahmen" }).click();
  await click("Vertikal");
  await click("Modul hinzufügen");
  await page.getByLabel("Modul 5", { exact: true }).selectOption("Jalousieschalter");
  await page.getByTitle("Modul 5 vorziehen").click();
  await click("Im Plan platzieren");
  await page.mouse.click(...(await pt(410, 200)));
  const marker = page.locator(`[data-hit="electrical ${lamps+2}"]`);
  assert.equal(await marker.locator("text").textContent(), "5");
  assert.ok(await marker.locator("text").evaluate(el => el.parentNode.getBBox().width <= 27));
  await page.getByLabel("Modul 2", { exact: true }).selectOption("TV-Dose");
  await page.getByLabel("Modul 3", { exact: true }).selectOption("Lichtschalter");
  const destinations=page.locator(".connections .targets input");
  await page.getByLabel("Schalter wählen").selectOption("2-Lichtschalter");
  const wish=page.getByLabel("Bedienwunsch im PDF");
  await wish.fill("Kurz ein, lang dimmen");
  await wish.press("Enter");
  await destinations.first().check();
  await page.locator(".connections button").click();
  const [switched]=await plans();
  assert.ok(switched.electrical.some(pt=>pt.uid&&pt.on));
  await page.locator(".connections button").click();
  await page.getByLabel("Schalter wählen").selectOption("3-Jalousieschalter");
  await page.locator(".connections .targets label").filter({hasText:"Terrassentür 3"}).first().locator("input").check();
  await page.locator(".connections button").click();
  assert.equal((await plans())[0].openings.find(o=>o.wall===0&&o.at===310).blindClosed,true);
  await page.locator(".connections button").click();
  await page.getByTitle("Modul 3 vorziehen").click();
  const moved=(await plans())[0].electrical[lamps+2];
  assert.equal(moved.actions[0].channel,"1-Lichtschalter");
  assert.ok(moved.links.some(l=>l.channel==="1-Lichtschalter"));
  await page.getByTitle("Modul 2 nach hinten").click();
  await click("Horizontal");
  await page.getByTitle("Rückgängig").click();
  assert.ok(await page.locator(".plan [data-hood]").count() > 0);
  await click("Auswahl");
  await sidebar("Wärmepumpe außen");
  await page.getByLabel("Außengerät anzeigen").check();
  await page.getByLabel("Hausseite").selectOption("0");
  assert.equal(await page.locator(".plan [data-outdoor]").count(), 1);
  await click("Elektro");
  await click("Deckenlicht");
  await page.locator(".addLamp").first().click();
  await page.getByLabel("Licht eingeschaltet").uncheck();
  await click("Messen");
  await page.mouse.click(...await pt(410, 200));
  await page.mouse.click(...await pt(710, 200));
  const dimension = page.getByLabel("Länge (cm)", {exact:true});
  await dimension.fill("250");
  await dimension.press("Enter");
  await click("Weitere Markierung");
  await click("Hinweispfeil");
  await page.mouse.click(...await pt(720, 340));
  await page.mouse.click(...await pt(840, 420));
  const note = page.getByLabel("Hinweis", {exact:true});
  await note.fill("Fenster prüfen");
  await note.press("Enter");
  const [edited] = await plans();
  assert.equal(edited.marks[0].end.x-edited.marks[0].x,250);
  assert.equal(edited.marks[1].text,"Fenster prüfen");
  assert.equal(edited.outdoor.side, 0);
  assert.equal(edited.electrical[lamps+3].on, false);
  assert.deepEqual(edited.electrical[lamps+2].frame, {
    vertical: true, modules: ["Steckdose", "TV-Dose", "Lichtschalter", "Jalousieschalter", "Netzwerkdose"],
  });
  assert.deepEqual(edited.electrical.slice(lamps).map(pt => pt.kind), ["Steckdose", "Netzwerkdose", "Kombirahmen", "Deckenleuchte"]);
  assert.equal(edited.electrical[lamps+1].note, "Büro");
  assert.equal(edited.electrical[lamps+0].height, 115);
  assert.equal(edited.electrical[lamps+0].y, 32);
  for (const [button, file] of [
    ["PDF exportieren · A3", "plan.pdf"],
    ["Projekt exportieren", "tini.json"],
  ]) {
    await click("Exportieren");
    const dl = page.waitForEvent("download", { timeout: 15000 });
    await click(button);
    if(file==="plan.pdf")await click("PDF herunterladen");
    await (await dl).saveAs(join(dir, file));
  }
  assert.equal(
    (await readFile(join(dir, "plan.pdf"))).subarray(0, 5).toString(),
    "%PDF-",
  );
  assert.ok((await readFile(join(dir, "plan.pdf"))).includes("WLAN-Ger"));
  const fullPdf=await readFile(join(dir,"plan.pdf"));
  assert.ok(fullPdf.includes("10 A"));
  assert.ok(fullPdf.includes("Schaltliste"));
  assert.ok(fullPdf.includes("Kurz ein, lang dimmen"));
  await click("Exportieren");
  await click("PDF exportieren · A3");
  const pdfDialog=page.getByRole("dialog",{name:"PDF exportieren"});
  await pdfDialog.getByRole("button",{name:"Trockenbau",exact:true}).click();
  assert.ok(!await pdfDialog.getByLabel("Möbel",{exact:true}).isChecked());
  assert.ok(!await pdfDialog.getByLabel("Schaltliste").isChecked());
  await pdfDialog.getByRole("button",{name:"Elektro",exact:true}).click();
  assert.ok(await pdfDialog.getByLabel("Schaltliste").isChecked());
  assert.ok(!await pdfDialog.getByLabel("WLAN-Geräte").isChecked());
  await pdfDialog.getByRole("button",{name:"Netzwerk",exact:true}).click();
  assert.ok(await pdfDialog.getByLabel(/nur für Netzwerk/).isChecked());
  await pdfDialog.getByRole("button",{name:"Alle auswählen"}).click();
  await pdfDialog.getByRole("button",{name:"Auswahl löschen"}).click();
  assert.ok(await pdfDialog.getByRole("button",{name:"PDF herunterladen"}).isDisabled());
  await pdfDialog.getByLabel("Schaltliste").check();
  await pdfDialog.getByPlaceholder("z. B. Entwurf 3").fill("Probe 4");
  const selectedDownload=page.waitForEvent("download");
  await click("PDF herunterladen");
  await (await selectedDownload).saveAs(join(dir,"selected.pdf"));
  const selectedPdf=await readFile(join(dir,"selected.pdf"));
  for(const s of ["Schaltliste","Probe 4","Kurz ein, lang dimmen"]) assert.ok(selectedPdf.includes(s));
  for(const s of ["WLAN-Ger","Grundriss","Anschlussliste","Wandplan"]) assert.ok(!selectedPdf.includes(s));
  await click("Exportieren");
  await page.locator("input[type=file]").setInputFiles(join(dir, "tini.json"));
  await page.locator(".menu").waitFor({state:"hidden"});
  assert.deepEqual((await plans())[1], edited);
  await page.reload();
  await click("3D-Ansicht");
  // Cold WebGL startup uses software rendering on the hosted Chrome runner.
  try {
    await page.locator(".scene canvas").waitFor({ timeout: 30000 });
  } catch (error) {
    console.error("3D startup", errors, await page.locator("main").innerText());
    throw error;
  }
  const lighting = page.getByRole("button", { name: "Licht", exact: true });
  await lighting.click();
  assert.equal(await lighting.getAttribute("aria-pressed"), "true");
  await lighting.click();
  assert.equal(await lighting.getAttribute("aria-pressed"), "false");
  const removedLighting = page.getByRole("button", { name: /^(Schatten|Schnelllicht)$/ });
  assert.equal(await removedLighting.count(),0);
  const windows = page.getByLabel("Fensterstellung");
  for (const mode of ["gekippt", "offen"]) {
    await windows.selectOption(mode);
    assert.equal(await windows.inputValue(), mode);
  }
  const scene=page.locator(".scene");
  const doorButton=scene.locator(".openingTools button").filter({hasText:"Türen"});
  await doorButton.click();
  assert.equal(await doorButton.getAttribute("aria-label"),"Türen schließen");
  await scene.getByTitle("Darstellung 3D").click();
  const doorLayer=scene.getByLabel("Türen",{exact:true});
  await doorLayer.uncheck();
  assert.ok(await doorButton.isDisabled());
  await doorLayer.check();
  assert.equal(await doorButton.getAttribute("aria-pressed"),"true");
  await scene.getByTitle("Darstellung 3D").click();
  const shadeButton = page.getByRole("button", { name: "Alle schließen", exact: true });
  const originalCanvas = await page.locator(".scene canvas").elementHandle();
  await shadeButton.click();
  assert.ok(await originalCanvas.evaluate(el => el.isConnected));
  const closed = (await plans())[1].openings;
  assert.ok(closed.every(o => !o.door || (o.wall < 4 && o.style === "Doppeltür") ?
    o.blindClosed : o.blindClosed === undefined));
  assert.equal(closed.find(o => o.at === 676).blind, "ZIP-Screen");
  await page.getByTitle("Rückgängig").click();
  assert.deepEqual((await plans())[1], edited);
  await shadeButton.click();
  await sidebar("Sonnenschutz");
  const blindType = page.getByLabel("Sonnenschutz für alle", { exact: true });
  assert.equal(await blindType.inputValue(), "");
  await blindType.selectOption("ZIP-Screen");
  assert.equal(await blindType.inputValue(), "ZIP-Screen");
  await blindType.selectOption("Rollladen");
  assert.equal(await blindType.inputValue(), "Rollladen");
  assert.ok((await plans())[1].openings.filter(o => o.door && o.wall < 4 && o.style === "Doppeltür")
    .every(o => o.blind === "Rollladen"));
  await click("Grundstück");
  const roof = page.getByRole("button", { name: "Dach", exact: true });
  assert.equal(await roof.getAttribute("aria-pressed"), "false");
  await click("Dach");
  const solar = page.getByRole("button", { name: "Solarmodule", exact: true });
  assert.equal(await solar.getAttribute("aria-pressed"), "false");
  await solar.click();
  assert.equal((await plans())[1].solar, true);
  await click("Grundstück");
  assert.equal(await roof.getAttribute("aria-pressed"), "true");
  assert.equal(await solar.getAttribute("aria-pressed"), "true");
  await solar.click();
  assert.equal((await plans())[1].solar, false);
  await click("Rundgang");
  await page.getByLabel("Sichtfeld").selectOption("85");
  assert.equal(await page.getByLabel("Sichtfeld").inputValue(), "85");
  assert.ok(await page.locator("aside .roomlist").isVisible());
  assert.doesNotMatch(await scene.locator(".walktools").innerText(),/Griff antippen|WASD/);
  assert.equal(await scene.getByText(/dBm/).count(),0);
  assert.equal(await removedLighting.count(),0);
  // The bedroom viewpoint looks straight at its oak door. With all blinds
  // down, switching on ceiling lights must brighten the closed leaf itself.
  assert.equal(await doorButton.getAttribute("aria-label"),"Türen schließen");
  await doorButton.click();
  assert.equal(await doorButton.getAttribute("aria-label"),"Türen öffnen");
  await page.getByLabel("Standort",{exact:true}).selectOption({label:"Schlafzimmer"});
  async function doorBrightness(){
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const box=await page.locator(".scene canvas").boundingBox();
    const clip={x:box.x+box.width/2-8,y:box.y+box.height/2-8,width:16,height:16};
    const png=await page.screenshot({clip,timeout:20000});
    return page.evaluate(async data=>{
      const image=new Image();
      image.src="data:image/png;base64,"+data;
      await image.decode();
      const ctx=document.createElement("canvas").getContext("2d");
      ctx.drawImage(image,0,0,1,1);
      const [r,g,b]=ctx.getImageData(0,0,1,1).data;
      return (r+g+b)/3;
    },png.toString("base64"));
  }
  const darkDoor=await doorBrightness();
  await lighting.click();
  const litDoor=await doorBrightness();
  console.log("Closed door, ceiling lights off/on",darkDoor,litDoor);
  assert.ok(litDoor>darkDoor+20);
  await lighting.click();
  await click("Alle öffnen");
  assert.ok((await plans())[1].openings.every(o => !o.blindClosed));
  await page.getByLabel("Standort", { exact: true }).selectOption("deck");
  await page.getByLabel("Standort", { exact: true }).selectOption("outside");
  await page.getByLabel("Standort", { exact: true }).selectOption("0");
  await page.keyboard.down("w");
  await page.waitForTimeout(300);
  await page.keyboard.up("w");
  await click("Grundriss");
  await page.locator(".project").click();
  await startPlan("Standard");
  await createPlan();
  const standard = (await plans()).at(-1);
  assert.equal(standard.name, "Standard");
  assert.ok(standard.labels.some(l => l.name === "Zimmer 1"));
  await page.reload();
  await page.locator(".project").waitFor();
  assert.equal(await page.locator(".project").innerText(), "Standard");
  const previous = await plans();
  await page.locator(".project").click();
  await startPlan("Leerer Grundriss");
  await createPlan();
  const blank = (await plans()).at(-1);
  assert.deepEqual((await plans()).slice(0, -1), previous);
  assert.deepEqual(blank.walls, base.walls.slice(0, 4));
  assert.deepEqual([blank.items, blank.openings, blank.labels], [[], [], []]);
  assert.equal(blank.deck.enabled, false);
  assert.equal(await page.locator(".roomlist button").count(), 1);
  // Use the real multi-page A3 export as a private background.
  await sidebar("Planvorlage");
  await page.locator("aside input[type=file]").setInputFiles(join(dir,"plan.pdf"));
  const preview=page.locator("dialog.calibrate image");
  await preview.waitFor({timeout:30000});
  const rect=await preview.boundingBox();
  for (const fraction of [.2,.8]) await page.mouse.click(rect.x+rect.width*fraction,rect.y+rect.height*.5);
  await page.locator("dialog.calibrate button.active").click();
  await page.locator(".plan image").waitFor();
  const withReference=(await plans()).at(-1);
  assert.ok(Math.abs(withReference.reference.width-2680)<12);
  await click("Auswahl");
  for(const [x,y] of [[320,210],[650,300],[1040,360]]){
    await click("Möbel");
    await page.locator("button.list").filter({hasText:"Nachttisch"}).click();
    await page.mouse.click(...await pt(x,y));
  }
  await click("Mehrfach");
  for(const [x,y] of [[320,210],[650,300]])await page.mouse.click(...await pt(x,y));
  await click("Mitte Y");
  await click("Horizontal");
  await click("Gruppieren");
  const arranged=(await plans()).at(-1).items;
  assert.ok(arranged[0].group&&arranged.every(f=>f.group===arranged[0].group&&f.y===arranged[0].y));
  assert.equal(arranged[1].x,(arranged[0].x+arranged[2].x)/2);
  await click("Nachttisch · 3");
  await page.getByLabel("Aufstellen auf").selectOption("0");
  await page.getByLabel("Oberfläche").selectOption("Holz");
  await page.getByTitle("Eiche",{exact:true}).click();
  const stacked=(await plans()).at(-1);
  assert.equal(stacked.items[2].lift,stacked.items[0].h);
  assert.equal(stacked.items[2].surface,"Holz");
  assert.equal(stacked.items[2].finish,"#c59967");
  assert.deepEqual(await page.locator("nav button").allTextContents(), ["Grundriss","3D-Ansicht","Rundgang"]);
  await page.locator(".zoom").getByTitle("Vergrößern").click();
  const savedBox=await page.locator(".plan").getAttribute("viewBox");
  const planLayers=page.locator(".canvas").getByTitle("Darstellung",{exact:true});
  const sceneLayers=scene.getByTitle("Darstellung 3D");
  await planLayers.click();
  await page.getByLabel("Möbel",{exact:true}).uncheck();
  assert.equal(await furniture.count(),0);
  await click("3D-Ansicht");
  await scene.locator("canvas").waitFor({timeout:30000});
  assert.equal(await page.locator(".plan").count(),0);
  await sceneLayers.click();
  const furnitureLayer=scene.getByLabel("Möbel",{exact:true});
  assert.equal(await furnitureLayer.isChecked(),false);
  await furnitureLayer.check();
  await sceneLayers.click();
  const pan=scene.getByTitle("Ansicht verschieben");
  await pan.click();
  assert.equal(await pan.getAttribute("aria-pressed"),"true");
  const pane=await scene.locator("canvas").boundingBox();
  await page.mouse.move(pane.x+pane.width/2,pane.y+pane.height/2);
  await page.mouse.down();
  await page.mouse.move(pane.x+pane.width/2+62,pane.y+pane.height/2+30,{steps:4});
  await page.mouse.up();
  await click("Rundgang");
  await scene.getByLabel("Standort",{exact:true}).waitFor();
  await click("3D-Ansicht");
  await pan.waitFor();
  await click("Grundriss");
  assert.equal(await furniture.count(),stacked.items.length);
  assert.equal(await page.locator(".plan").getAttribute("viewBox"),savedBox);
  await page.getByTitle("Einpassen").click();
  assert.equal(await scene.count(),0);
  // A file share never embeds the private reference, coordinates or version history.
  await page.getByRole("button",{name:"Teilen",exact:true}).click();
  const zipDownload=page.waitForEvent("download");
  await page.getByText(/Datei laden ·/).click();
  const archive=await readFile(await (await zipDownload).path());
  const transferred=JSON.parse(strFromU8(unzipSync(archive)["projekt.json"]));
  assert.equal(transferred.plan.reference,undefined);
  assert.equal(transferred.plan.latitude,undefined);
  assert.deepEqual(transferred.plan.items,stacked.items);
  await page.keyboard.press("Escape");
  async function importProject(name,buffer){
    await click("Exportieren");
    await page.locator(".menu input[type=file]").setInputFiles({name,buffer,mimeType:"application/zip"});
    await page.locator(".menu").waitFor({state:"hidden"});
  }
  await importProject("Projekt.tini.zip",archive);
  assert.deepEqual((await plans()).at(-1),transferred.plan);
  const xml=`<home wallHeight="265"><compass northDirection="1.5707963267948966"/>
    <wall xStart="-50" yStart="30" xEnd="1850" yEnd="30" thickness="20"/>
    <wall xStart="1850" yStart="30" xEnd="1850" yEnd="1030" thickness="20"/>
    <wall xStart="1850" yStart="1030" xEnd="-50" yEnd="1030" thickness="20"/>
    <wall xStart="-50" yStart="1030" xEnd="-50" yEnd="30" thickness="20"/>
    <wall xStart="550" yStart="30" xEnd="550" yEnd="1030" thickness="12"/>
    <room name="Studio" floorColor="FFAABBCC"><point x="0" y="60"/><point x="500" y="60"/><point x="500" y="700"/><point x="0" y="700"/></room>
    <doorOrWindow name="Tür" x="550" y="500" angle="1.57079632679" width="90" height="210" depth="12"/>
    <doorOrWindow name="Fenster" x="280" y="30" width="125" depth="20" height="110" elevation="80"/>
    <pieceOfFurniture name="Kommode" x="700" y="200" width="180" depth="42" height="75"/>
  </home>`;
  await importProject("Familie.sh3d",Buffer.from(zipSync({"Home.xml":strToU8(xml)})));
  await click("Als neues Projekt öffnen");
  const imported=(await plans()).at(-1);
  assert.equal(imported.walls.length,5);
  assert.equal(imported.walls[0].end.x,1920);
  assert.equal(imported.walls[1].end.y,1020);
  assert.equal(imported.labels[0].floorColor,"#AABBCC");
  assert.equal(imported.openings[0].wall,4);
  assert.equal(imported.openings[1].s,80);
  assert.equal(imported.items[0].x,760);
  assert.equal(imported.north,90);
  await sidebar("Hauseinstellungen");
  await click("Grundform bearbeiten");
  await page.locator(".editSlab .shapePad").waitFor();
  await page.locator(".editSlab").getByTitle("Zurück").click();
  await page.getByLabel("Breite (cm)",{exact:true}).fill("2110");
  await click("Bodenplatte ändern");
  assert.equal((await plans()).at(-1).walls[0].end.x,2110);
  await page.locator(".project").click();
  await click("Projektverwaltung");
  await click("Versionen");
  await page.getByLabel("Versionsname").fill("Erste Fassung");
  await click("Version speichern");
  await page.locator(".versionRow").filter({hasText:"Erste Fassung"}).getByText("Als Kopie öffnen").click();
  assert.ok((await plans()).at(-1).name.includes("Erste Fassung"));
  await page.locator(".project").click();
  await click("In den Papierkorb");
  await page.locator(".project").click();
  await click("Projektverwaltung");
  await click("Papierkorb");
  await click("Wiederherstellen");
  assert.ok((await plans()).at(-1).name.includes("Erste Fassung"));
  await page.locator(".library [title=Schließen]").click();
  // The cut-out of a concave slab is neither room area nor a place to put a wall.
  await page.locator(".project").click();
  await startPlan("Leerer Grundriss");
  await click("L-Form");
  await createPlan();
  const ell=(await plans()).at(-1);
  assert.equal(ell.outline.length,6);
  assert.equal(ell.walls.length,6);
  assert.equal(await page.locator(".roomlist button").count(),1);
  assert.match(await page.locator(".facts").innerText(),/107,04/);
  assert.ok(await page.locator(".banner").isVisible());
  await click("Wand");
  for(const q of [[510,210],[1200,710]])await page.mouse.click(...await pt(...q));
  assert.equal((await plans()).at(-1).walls.length,6);
  await click("Fenster");
  await page.mouse.click(...await pt(16,310));
  const withWindow=(await plans()).at(-1);
  assert.equal(withWindow.openings[0].wall,5);
  await page.reload();
  await page.locator(".plan").waitFor();
  assert.deepEqual((await plans()).at(-1),withWindow);
  await click("3D-Ansicht");
  await page.locator(".scene canvas").first().waitFor();
  await click("Dach");
  await click("Grundriss");
  const ring=[[0,0],[900,0],[900,500],[550,500],[550,800],[0,800]];
  const walls=ring.map(([x,y],i)=>{
    const [u,v]=ring[(i+1)%ring.length];
    return `<wall xStart="${x}" yStart="${y}" xEnd="${u}" yEnd="${v}" thickness="20"/>`;
  });
  await importProject("Winkel.sh3d",Buffer.from(zipSync({"Home.xml":strToU8("<home>"+walls.reverse().join("")+"</home>")})));
  await click("Als neues Projekt öffnen");
  const traced=(await plans()).at(-1);
  assert.equal(traced.outline.length,6);
  assert.equal(Math.max(...traced.outline.map(q=>q.x)),920);
  await migrate(edited,true);
  assert.deepEqual(await plans(), [base, edited]);
  const tablet = await browser.newPage({
    viewport: { width: 1024, height: 768 },
    hasTouch: true,
  });
  tablet.on("pageerror", (e) => errors.push(e.message));
  await tablet.goto(url);
  await tablet.getByTitle("Seitenleiste",{exact:true}).tap();
  const summary=tablet.locator(".roomlist summary");
  await summary.tap();
  assert.ok(await tablet.locator(".roomEntries").isVisible());
  await summary.tap();
  assert.ok(await tablet.locator(".roomEntries").isHidden());
  await tablet.locator("aside .hideSide").tap();
  // Zoom around the moving midpoint without committing the first finger as a door.
  await tablet.getByRole("button",{name:"Haupthaus",exact:true}).tap();
  await tablet.getByText("Tür", {exact:true}).tap();
  const touch=await tablet.context().newCDPSession(tablet);
  const initialBox=await tablet.locator(".plan").getAttribute("viewBox");
  const finger=(type,xs)=>touch.send("Input.dispatchTouchEvent",{
    type,touchPoints:xs.map((x,id)=>({x,y:350,id:id+1}))
  });
  await finger("touchStart",[320,520]);
  await finger("touchMove",[315,565]);
  await finger("touchMove",[310,610]);
  await finger("touchEnd",[]);
  await tablet.waitForFunction(()=>parseInt(document.querySelector(".zoom").textContent)>130);
  assert.notEqual(await tablet.locator(".plan").getAttribute("viewBox"),initialBox);
  assert.deepEqual((await plans(tablet))[0].openings,base.openings);
  await tablet.getByTitle("Einpassen").tap();
  await tablet.getByText("Wand", { exact: true }).tap();
  const [x, y] = await tablet.locator(".plan").evaluate((el) => {
    const p = new DOMPoint(210, 130).matrixTransform(el.getScreenCTM());
    return [p.x, p.y];
  });
  await tablet.touchscreen.tap(x, y);
  await tablet.touchscreen.tap(x, y + 100);
  assert.equal((await plans(tablet))[0].walls.length,base.walls.length+1);
  await tablet.getByTitle("Elektro", { exact: true }).tap();
  await tablet.locator(".device").filter({ hasText: "Netzwerkdose" }).tap();
  await tablet.touchscreen.tap(x, y);
  await tablet.locator(`[data-hit="electrical ${lamps}"]`).waitFor();
  await tablet.getByText("Löschen", { exact: true }).tap();
  assert.equal(await tablet.locator(`[data-hit="electrical ${lamps}"]`).count(), 0);
  await tablet.getByText("3D-Ansicht",{exact:true}).tap();
  const tabletScene=tablet.locator(".scene");
  await tabletScene.locator("canvas").waitFor({timeout:30000});
  await tabletScene.getByTitle("Darstellung 3D").tap();
  await tabletScene.getByLabel("Möbel",{exact:true}).uncheck();
  await tablet.getByText("Rundgang",{exact:true}).tap();
  await tabletScene.getByLabel("Standort",{exact:true}).waitFor();
  await tablet.getByText("Grundriss",{exact:true}).tap();
  await tablet.locator(".plan").waitFor();
  assert.equal(await tablet.locator('.plan [data-hit^="items "]').count(),0);
  await tablet.getByTitle("Darstellung",{exact:true}).tap();
  await tablet.getByLabel("Möbel",{exact:true}).check();
  assert.equal(await tablet.locator('.plan [data-hit^="items "]').count(),base.items.length);
  await tablet.close();
  const large = {
    ...edited, name: "Groß & schön",
    items: Array.from({ length: 500 }, (_, i) => ({
      ...base.items[i % base.items.length],
      x: 100 + (i * 197) % 1400, y: 80 + (i * 113) % 670, r: i % 360,
    })),
  };
  for (const draft of [base, {...base, solar:true}, wireless, shaped, withGarage, standard, blank, withWindow, stacked, large]) {
    await migrate(draft);
    await page.getByRole("button", { name: "Teilen", exact: true }).click();
    await click("Alternativ per Link");
    const link = await page.getByLabel("Freigabelink").inputValue();
    console.log("Share length", draft.name, link.length);
    assert.ok(link.startsWith(url + "#plan=1."));
    assert.ok(link.length < (draft === large ? 65536 : draft === shaped || draft === withGarage || draft === wireless ? 8000 : 2048));
    const recipient = await context.newPage();
    await recipient.goto(link);
    await recipient.waitForFunction(() => !location.hash);
    assert.equal(recipient.url(), url);
    const { latitude, longitude, reference, ...shared } = draft;
    const copies = [draft, { ...shared, name: draft.name + " 2" }];
    await recipient.locator(".project").filter({hasText:copies[1].name}).waitFor();
    await plans(recipient);
    assert.deepEqual(await plans(), copies);
    await recipient.reload();
    await recipient.locator(".project").waitFor();
    assert.equal(await recipient.locator(".project").innerText(), copies[1].name);
    await recipient.goto(link.slice(0, -6));
    await recipient.getByText("Ungültiger oder unvollständiger Link.").waitFor();
    assert.equal(recipient.url(), url);
    assert.deepEqual(await plans(), copies);
    await recipient.close();
  }
  assert.deepEqual(errors, []);
}

let browser;
try {
  browser = await chromium.launch({
    executablePath: chrome,
    args: ["--enable-unsafe-swiftshader"],
  });
  await checkPlanner(browser);
} finally {
  await browser?.close();
  await server.close();
  await rm(dir, { recursive: true, force: true });
}
console.log(`${quick ? "Quick" : "Production"} smoke checks passed in ${((performance.now()-started)/1000).toFixed(2)} s`);
