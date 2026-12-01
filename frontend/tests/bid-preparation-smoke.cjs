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
  const room={room:row,items:[
    {id:"memo",title:"Note sur les moyens humains et techniques",requirement:"QA",source:{filename:"RC.pdf",initial_stage:"submission"},stage:"submission",document_status:"missing"},
    {id:"identification",title:"Fiche d’identité",requirement:"QA",source:{filename:"RC.pdf",initial_stage:"submission"},stage:"submission",document_status:"missing"},
  ],drafts:[],rfqs:[],lines:[],estimate:"75300",assumptions:{},
    pricing:{ht:"0",vat:"0",ttc:"0",profit:null,margin:null,complete:false},audit:[{code:"pricing",severity:"blocker",message:"Chiffrage incomplet."}]};
  let uploaded=false, followed=false, complete=false, approved=false, opened=0, supplierSaved=false;
  let documentTitle="Justificatif QA";
  const currentRoom=()=>({...room,room:{...row,readiness:approved?"ready":"draft"},
    pricing:{...room.pricing,complete},audit:complete?[]:room.audit});
  await ctx.route("**/api/**",async route=>{
   const url=new URL(route.request().url());
   const p=url.pathname.replace("/api/preparation","");
   if(p==="/api/opportunity-detail")return route.fulfill({json:{company:{company_id:"test-company"},opportunity:{id:row.reference,source_ref:row.reference,official_title:row.title,title:{fr:row.title,ar:row.title},buyer:{fr:"Acheteur QA",ar:"صاحب الصفقة"},multi_lot:false,saved:followed}}});
   if(p==="/api/opportunity-save"){ followed=true; return route.fulfill({json:{saved:true}}); }
   if(p==="/capabilities")return route.fulfill({json:{enabled:true,rfq_email:false,supplier_discovery:true}});
   if(p==="/vault"){
    if(route.request().method()==="POST"){
      const sent=route.request().postDataJSON();
      assert.equal(sent.issuer,"QA"); assert.equal(sent.filename,"qa.pdf"); uploaded=true;
    }
    return route.fulfill({json:{types:[{code:"technical",label_ar:"بطاقة تقنية",label_fr:"Fiche technique"}],
      documents:uploaded?[{id:"doc",version_id:"v1",title:documentTitle,filename:"qa.pdf",status:"expiring",scan_status:"clean",document_type:"technical",expiry_date:fixed}]:[]}});
   }
   if(p==="/vault/doc"&&route.request().method()==="PATCH"){
    assert.deepEqual(route.request().postDataJSON(),{version_id:"v1",title:"Justificatif renommé"});
    documentTitle="Justificatif renommé";
    return route.fulfill({json:{id:"doc",version_id:"v1",title:documentTitle}});
   }
   if(p==="/vault/versions/v1/review")return route.fulfill({json:{readable_sections:2,missing_fields:[],ai_status:"not_requested",findings:[]}});
   if(p==="/suppliers/discover"){
    assert.equal(route.request().postDataJSON().city,"Casablanca");
    assert.equal(route.request().postDataJSON().category,"Switch réseau");
    return route.fulfill({json:[{name:"Fournisseur QA",city:"Casablanca",evidence:"Site de test",source_url:"https://supplier.example/catalogue",source_title:"Catalogue QA"}]});
   }
   if(p==="/suppliers"){
    if(route.request().method()==="POST"){
     assert.equal(route.request().postDataJSON().email,"supplier@example.invalid");
     supplierSaved=true;
     return route.fulfill({json:{id:"supplier-qa"}});
    }
    return route.fulfill({json:supplierSaved?[{id:"supplier-qa",name:"Fournisseur QA",contact_id:"contact-qa"}]:[]});
   }
   if(p==="/notifications")return route.fulfill({json:[]});
   if(p==="/preferences")return route.fulfill({json:{expiry:{enabled:true,language:"fr"}}});
   if(p==="/rooms/room-test/official-forms")return route.fulfill({json:[]});
   if(p==="/rooms"){
    if(route.request().method()==="GET"){
     assert.equal(url.searchParams.get("reference"),row.reference);
     assert.equal(url.searchParams.get("lot"),"0");
     return route.fulfill({json:opened ? currentRoom() : null});
    }
    assert.ok(followed, "a direct start first saves the tender");
    opened++;
    return route.fulfill({json:room});
   }
   if(p==="/rooms/room-test/pricing/lines"){complete=true; return route.fulfill({json:{}});}
   if(p==="/rooms/room-test/approve"){assert.ok(complete);approved=true;return route.fulfill({json:{}});}
   if(p==="/rooms/room-test/export"){
    assert.ok(approved);
    return route.fulfill({status:200,contentType:"application/zip",body:Buffer.from("PK")});
   }
   if(p==="/rooms/room-test")return route.fulfill({json:currentRoom()});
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
  await page.getByRole("button",{name:ar?"تعديل بيانات الوثيقة":"Modifier les informations",exact:true}).click();
  const metadataForm=page.locator("form").filter({has:page.getByRole("button",{name:ar?"احفظ التعديلات":"Enregistrer les modifications",exact:true})});
  assert.equal(await metadataForm.locator('input[type=file]').count(),0);
  await metadataForm.locator('input[name=title]').fill("Justificatif renommé");
  await metadataForm.getByRole("button",{name:ar?"احفظ التعديلات":"Enregistrer les modifications",exact:true}).click();
  await page.getByText("Justificatif renommé",{exact:true}).waitFor();
  await page.getByRole("button",{name:ar?"افحص الوثيقة":"Contrôler le document",exact:true}).click();
  await page.getByText(ar?"2 مقاطع قابلة للقراءة":"2 passages lisibles",{exact:true}).waitFor();
  assert.equal(await page.locator("main").evaluate(element=>element.closest("[dir]").dir),ar?"rtl":"ltr");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  if(root) await page.screenshot({path:path.join(root,ar?"vault-ar.png":"vault-fr.png"),fullPage:true});
  await page.goto(origin+"/preparation?reference=TEST-UI%2F2026");
  await page.getByRole("button",{name:ar?"ابدأ التحضير":"Démarrer la préparation",exact:true}).click();
  const steps=page.getByRole("navigation",{name:ar?"مراحل التحضير":"Étapes de préparation",exact:true});
  await steps.waitFor();
  assert.equal(await steps.getByRole("button").count(),3);
  await page.getByRole("button",{name:ar?"نماذج Word":"Modèles Word",exact:true}).click();
  await page.getByText(ar?"إعداد مذكرة الوسائل":"Rédiger la note sur les moyens",{exact:true}).waitFor();
  await page.getByText(ar?"إنشاء بطاقة تعريف الشركة":"Créer une fiche d’identité",{exact:true}).waitFor();
  const review=steps.getByRole("button",{name:ar?"المراجعة والتصدير":"Vérifier et exporter",exact:true});
  await review.click();
  const approve=page.getByRole("button",{name:ar?"اعتماد التحضير":"Approuver la préparation",exact:true});
  assert.ok(await approve.isDisabled());
  await page.getByRole("button",{name:ar?"إكمال التسعير أو البطاقات":"Compléter le prix ou les fiches",exact:true}).click();
  for(const [key,value] of Object.entries({number:"1",description:"QA",quantity:"2",price:"100",vat:"20"})){
   await page.locator("input[name="+key+"]").fill(value);
  }
  await page.getByRole("button",{name:ar?"حفظ السطر":"Enregistrer la ligne",exact:true}).click();
  await page.getByText(ar?"تم تنفيذ الإجراء.":"Action terminée.",{exact:true}).waitFor();
  await review.click();
  page.once("dialog",dialog=>dialog.accept());
  await approve.click();
  const exportPack=page.getByRole("button",{name:ar?"تنزيل ملف ZIP":"Télécharger le ZIP",exact:true});
  await exportPack.waitFor();
  const downloaded=page.waitForEvent("download");
  await exportPack.click();
  assert.equal((await downloaded).suggestedFilename(),"dossier-a-verifier.zip");
  await page.reload();
  await exportPack.waitFor();
  assert.equal(opened,1,"an existing room must resume with no new POST");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  if(!ar){
   await page.goto(origin+"/preparation?reference=TEST-UI%2F2026&section=devis");
   await page.getByRole("button",{name:"Chercher sur le web",exact:true}).click();
   assert.equal(supplierSaved,false);
   await page.locator("input[name=category]").fill("Switch réseau");
   await page.getByRole("button",{name:"Rechercher des fournisseurs",exact:true}).click();
   await page.getByRole("link",{name:/Catalogue QA/}).waitFor();
   await page.getByRole("button",{name:"Retenir ce fournisseur",exact:true}).click();
   await page.getByLabel("E-mail professionnel vérifié sur le site").fill("supplier@example.invalid");
   await page.getByRole("button",{name:"Ajouter le contact vérifié",exact:true}).click();
   await page.getByRole("button",{name:"Ajouté au répertoire",exact:true}).waitFor();
   assert.ok(supplierSaved);
  }
  if(root) await page.screenshot({path:path.join(root,ar?"room-ar.png":"room-fr.png"),fullPage:true});
  assert.deepEqual(faults,[]);
  await ctx.close();
  console.log("PASS", ar?"AR RTL":"FR", "vault upload, direct start, three steps, approval and ZIP at 360px");
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
