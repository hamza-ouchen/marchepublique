const assert=require("node:assert/strict");
const {chromium}=require(process.env.SOU9NA_QA_PLAYWRIGHT);
const path=require("node:path");
const root=process.env.SOU9NA_BIDPREP_QA_DIR;
const origin=process.env.SOU9NA_BIDPREP_TEST_URL ?? "http://127.0.0.1:3034";
const fixed="2026-12-15";
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 for(const ar of [false,true]){
  const ctx=await browser.newContext({viewport:{width:360,height:800},acceptDownloads:true});
  await ctx.addInitScript(ar=>{
   localStorage.setItem("sou9na_auth",JSON.stringify({role:"entreprise",token:"test"}));
   localStorage.setItem("sou9na-lang",ar?"ar":"fr");
  },ar);
  const row={id:"room-test",reference:"TEST-UI/2026",title:"Marché de test",lot:0,readiness:"draft",scope_reviewed:false};
  const room={room:row,items:[],drafts:[],rfqs:[],lines:[],estimate:"75300",assumptions:{},
    pricing:{ht:"0",vat:"0",ttc:"0",profit:null,margin:null,complete:false},audit:[{code:"pricing",severity:"blocker",message:"Chiffrage incomplet."}]};
  let uploaded=false;
  await ctx.route("**/api/**",async route=>{
   const url=new URL(route.request().url());
   const p=url.pathname.replace("/api/preparation","");
   if(p==="/api/opportunity-detail")return route.fulfill({json:{opportunity:{id:row.reference,official_title:row.title,title:{fr:row.title,ar:row.title},multi_lot:false}}});
   if(p==="/capabilities")return route.fulfill({json:{enabled:true,rfq_email:false}});
   if(p==="/vault"){
    if(route.request().method()==="POST"){
      const sent=route.request().postDataJSON();
      assert.equal(sent.issuer,"QA"); assert.equal(sent.filename,"qa.pdf"); uploaded=true;
    }
    return route.fulfill({json:{types:[{code:"technical",label_ar:"بطاقة تقنية",label_fr:"Fiche technique"}],
      documents:uploaded?[{id:"doc",version_id:"v1",title:"Justificatif QA",filename:"qa.pdf",status:"expiring",scan_status:"clean",document_type:"technical",expiry_date:fixed}]:[]}});
   }
   if(p==="/suppliers")return route.fulfill({json:[]});
   if(p==="/notifications")return route.fulfill({json:[]});
   if(p==="/preferences")return route.fulfill({json:{expiry:{enabled:true,language:"fr"}}});
   if(p==="/rooms"||p==="/rooms/room-test")return route.fulfill({json:room});
   return route.fulfill({status:404,json:{detail:"Unknown route"}});
  });
  const page=await ctx.newPage();
  const faults=[];page.on("pageerror",err=>faults.push(err.message));
  await page.goto(origin+"/preparation?view=vault");
  await page.locator('input[name=title]').fill("Justificatif QA");
  await page.locator('input[name=issuer]').fill("QA");
  await page.locator('input[name=issue_date]').fill("2026-11-28");
  await page.locator('input[name=expiry_date]').fill(fixed);
  await page.locator('input[type=file]').first().setInputFiles({name:"qa.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4\nQA")});
  await page.getByRole("button",{name:ar?"إيداع الوثيقة":"Déposer la pièce"}).click();
  await page.getByText("Justificatif QA",{exact:true}).waitFor();
  assert.equal(await page.locator("main").getAttribute("dir"),ar?"rtl":"ltr");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  if(root) await page.screenshot({path:path.join(root,ar?"vault-ar.png":"vault-fr.png"),fullPage:true});
  await page.goto(origin+"/preparation?reference=TEST-UI%2F2026");
  await page.getByRole("button",{name:ar?"فتح مساحة التحضير":"Ouvrir la salle de préparation"}).click();
  await page.getByRole("button",{name:ar?"المراجعة":"Contrôle",exact:true}).click();
  assert.ok(await page.getByRole("button",{name:ar?"اعتماد التحضير":"Approuver la préparation"}).isDisabled());
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  if(root) await page.screenshot({path:path.join(root,ar?"room-ar.png":"room-fr.png"),fullPage:true});
  assert.deepEqual(faults,[]);
  await ctx.close();
  console.log("PASS", ar?"AR RTL":"FR", "vault upload, preparation checklist, approval gate, mobile 360px and screenshots");
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
