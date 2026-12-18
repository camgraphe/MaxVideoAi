import assert from 'node:assert/strict';
import test from 'node:test';
import {chromium,expect} from '@playwright/test';
import {startWorkspaceReferenceFixture} from './helpers/workspace-reference-browser-fixture';
import {sumUsage} from '../frontend/server/admin-assistant-review/milo-sources';

const source=`import './components/admin-system/shell/admin-workspace.css';
import './components/admin-system/shell/admin-controls.css';
import './components/admin-system/shell/admin-register.css';
import './components/admin-system/shell/admin-report.css';
import {createRoot} from 'react-dom/client';
import {MiloOverview} from './app/(core)/admin/assistants/_components/MiloOverview';
const total={accounts:3,requests:12,complete:11,partial:1,failed:0,spendingLimits:0,repeatAccounts:2,
  activeCreators:4,creatorsUsingMilo:1,largestAccountRequests:5,proposals:2,useful:1,needsWork:1};
const metrics={status:'available',from:'2026-12-11T23:00:00Z',to:'2026-12-18T05:30:00Z',total,
  composer:{...total,source:'composer'},studio:{...total,source:'studio'},studioJobs:null,
  costs:{total:{minUsd:0.87,maxUsd:0.87,priced:12,unpriced:0},levels:[],workspaces:[]},sources:globalThis.fixtureConfig};
createRoot(document.getElementById('root')).render(<main className="admin-workspace" style={{display:"block",maxWidth:1140,margin:"auto",padding:16}}>
  <p className="ar-note" style={{marginBottom:15}}>Aperçu de l’admin · Données de démonstration</p>
  <MiloOverview metrics={metrics} period="7d" href={period=>'?miloRange='+period} />
</main>);`;

test('admin can read known costs and control each provider independently, desktop and narrow mobile', {timeout:90000},async()=>{
  const base=sumUsage([]);
  const settings=(['page','search','youtube'] as const).map(kind=>({kind,revision:0,enabled:true,configured:true}));
  const clients=[
    {...base,kind:'page',admin:false,reads:4,ok:3,failed:1,priced:4},
    {...base,kind:'search',admin:false,reads:4,ok:4,priced:4,searches:4,input:49780,output:1104,minUsd:0.099711,maxUsd:0.099711},
    {...base,kind:'youtube',admin:false,reads:3,ok:2,priced:2,unpriced:1,unknown:1,input:15182,output:848,video:10692,audio:4052,minUsd:0.0060805,maxUsd:0.0060805},
  ];
  const admin=settings.map(({kind})=>({...base,kind,admin:true,...(kind==='youtube'?{reads:1,ok:1,priced:1,minUsd:0.00304,maxUsd:0.00304}:{})}));
  const config={canManage:true,settings,rows:[...clients,...admin],clients:sumUsage(clients),admin:sumUsage(admin),
    days:[{day:'2026-12-17',...sumUsage(clients)}]};
  const fixture=await startWorkspaceReferenceFixture({source,config});
  const browser=await chromium.launch();
  try{
    for(const width of [1366,390,320]){
      const page=await browser.newPage({viewport:{width,height:970}});
      const writes:unknown[]=[];
      const errors:string[]=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/api/admin/assistants/review',async route=>{
        const body=route.request().postDataJSON();writes.push(body);
        const {kind,revision,enabled}=body;
        await route.fulfill(writes.length===1 ? {json:{setting:{kind,enabled,revision:revision+1}}} : {status:409,json:{error:'setting_changed'}});
      });
      await page.goto(fixture.url+'/#sources');
      const tab=page.getByRole('tab',{name:'Web et YouTube'});
      await expect(tab).toHaveAttribute('aria-selected','true');
      await expect(page.getByText('0,97579 $',{exact:true})).toBeVisible();
      await expect(page.getByText(/1 lecture sans prix/)).toBeVisible();
      const costs=page.getByRole('table',{name:'Lectures clients par source'}).getByRole('cell',{name:'0,09971 $'});
      const box=await costs.boundingBox();
      assert.ok(box && box.x+box.width<=width,'The source cost is visible before horizontal scroll');
      await expect(page.getByRole('table',{name:'Lectures clients par source'})).toContainText('OpenAI');
      await expect(page.getByRole('link',{name:'30 j'})).toHaveAttribute('href',/\?miloRange=30d#sources/);
      const video=page.getByRole('switch',{name:'Vidéos YouTube'});
      const web=page.getByRole('switch',{name:'Recherche Web'});
      await expect(video).toBeChecked();
      assert.equal(writes.length,0);
      for(const theme of ['light','dark']){
        await page.locator('main').evaluate((node,t)=>node.setAttribute('data-admin-theme',t),theme);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
        if(process.env.MILO_JOURNEY_EVIDENCE) await page.locator('main').screenshot({
          path:`${process.env.MILO_JOURNEY_EVIDENCE}/sources-${width}-${theme}.png`,
        });
      }
      await video.click();
      await expect(video).not.toBeChecked();
      await expect(web).toBeChecked();
      assert.deepEqual(writes,[{action:'configure_source',kind:'youtube',revision:0,enabled:false}]);
      await video.click();
      await expect(page.getByText(/État à vérifier/)).toBeVisible();
      await expect(web).toBeChecked();
      assert.equal(errors.length,0,errors.join('\n'));
      await page.close();
    }
  }finally{await browser.close();await fixture.close();}
});
