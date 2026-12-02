const {chromium}=require('../.tmp/project-ui/node_modules/playwright');
const fs=require('fs');
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const report=[];
for(const [name,id,role,path] of [['users',1,'Super Admin','/users']]){
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});await context.addInitScript(({id,role})=>{localStorage.setItem('token','ui-theme-preview');localStorage.setItem('user',JSON.stringify({id,role_id:id,role_name:role,full_name:'Aditya Sethi',is_password_changed:1}));localStorage.setItem('solar_crm_tour_done','true');},{id,role});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',route=>{const u=new URL(route.request().url());let data=[];
 if(u.pathname==='/api/users')data=[{id:1,full_name:'Ayushi',username:'ayushi',email:'ayushi@example.com',role_id:1,role_name:'Super Admin',status:'Active'}];
 else if(u.pathname==='/api/reports/billing-tax')data={summary:{amount_without_gst:100000,gst_amount:8900,amount_with_gst:108900},rows:[],groups:[],count:0,definitions:[]};
 else if(u.pathname.includes('/subscription/'))data={status:'Active',plan:{max_users:0,feature_reports:1,feature_leads:1}};
 else if(u.pathname.includes('/dashboard/'))data={total_leads:258,won_leads:185,active_leads:73,total_revenue:1250000,total_installed_kw:840,todays_followups:25,total_assigned:258,new_leads:25,today_followups:12,pending_followups:8,converted:185,lost:2,upcoming_site_visits:4,statusBreakdown:[],sourcePerformance:[],monthlyTrend:[],recentLeads:[],activityFeed:[],teamLeaderboard:[],activityTimeline:[],teamPerformance:[],todaysFollowupsList:[],recentActivity:[]};
 else if(u.pathname==='/api/field-work/workspace')data={stats:{today_surveys:8},task_stats:{open_tasks:12},total_projects:25,projects:[],surveys:[],tasks:[],pending_entries:[],timezone:'Asia/Kolkata'};
 else if(u.pathname==='/api/portals/dashboard')data={metrics:{invoiced:1250000,collected:850000,pending_amount:400000,projects:12},breakdown:[],recent:[],attention:[],stuck_by_stage:[]};
 else if(u.pathname.includes('/settings'))data={company_name:'Solar CRM'};
 else if(u.pathname.includes('/sales-workflow/actions'))data={timezone:'Asia/Kolkata',actions:[]};
 return route.fulfill({json:{success:true,data}});});
 await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await page.goto('http://127.0.0.1:4174'+path);await page.waitForTimeout(700);await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:`release-reports/orange-theme/${name}-desktop.png`,fullPage:true,animations:'disabled'});
 const desktop=await page.evaluate(()=>({font:getComputedStyle(document.body).fontFamily,overflow:document.documentElement.scrollWidth>innerWidth+2,main:!!document.querySelector('main')}));
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);await page.screenshot({path:`release-reports/orange-theme/${name}-mobile.png`,fullPage:true,animations:'disabled'});const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);report.push({name,path,desktop,mobileOverflow:overflow,errors,headingColor:await page.getByText('User Management Directory',{exact:true}).evaluate(el=>getComputedStyle(el).color)});await context.close();}
fs.writeFileSync('release-reports/orange-theme/black-text-ui-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await browser.close();})().catch(e=>{console.error(e);process.exit(1)});
