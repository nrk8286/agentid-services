import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const worker = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
const site = readFileSync(new URL('../src/agentid-site.js', import.meta.url), 'utf8');
function extract(source, start, end) {
  const begin = source.indexOf(start);
  const stop = source.indexOf(end, begin + start.length);
  assert.ok(begin >= 0 && stop > begin, start);
  return source.slice(begin, stop);
}
const functionText = (src, fn) => extract(src, 'function ' + fn + '(', '\n}\n') + '\n}';
function fixture(tag = '') {
  const ready = [], clicks = [], sent = [], logged = [], dataLayer = [];
  const buttons = [
    {salesFunnelEvent:'begin_checkout', offerId:'report', offerValue:'2400'},
    {salesFunnelEvent:'select_offer', offerId:'kit', offerName:'Launch Kit', offerValue:'2900'},
  ].map(dataset => ({dataset, addEventListener: (_, fn) => clicks.push(fn)}));
  const sandbox = vm.createContext({
    URLSearchParams, crypto, cleanText: s=>s, googleTagId:()=>tag,
    googleAnalyticsId:()=>'G-TEST123456', googleAdsConversionSendTo:()=>'', dataLayer,
    setInterval:()=>1, setTimeout:()=>1, clearInterval:()=>{},
    document: {
      addEventListener: (name,fn) => { if(name === 'DOMContentLoaded') ready.push(fn); },
      querySelectorAll: selector => selector === '[data-sales-funnel-event]' ? buttons : [],
    },
    location:{pathname:'/pricing',search:'',hostname:'agentid.services',origin:'https://agentid.services'},
    sessionStorage:{getItem:()=>null,setItem:()=>{}},
    gtag:(...args)=>sent.push(args),
    fetch:async (url, opts)=>{assert.equal(url, '/api/events');logged.push(JSON.parse(opts.body));},
    __agentidAnalyticsConfig:{googleTagId:tag,googleAnalyticsId:'G-TEST123456'},
    __agentidOutcomeEventSeen:()=>false, agentidTrackGoogleAdsConversion:()=>{},
  });
  sandbox.window = sandbox;
  const run = code => vm.runInContext(code, sandbox, {timeout:1000});
  const render = (name, ...args) => {
    const html = sandbox[name](...args);
    run(extract(html, '<script>', '</script>').slice(8));
  };
  return {run, render, ready, clicks, sent, logged, dataLayer};
}

for (const tag of ['', 'GTM-ABC123']) {
  const mode = tag ? 'Tag Manager' : 'direct GA4';
  test(mode + ' sends one product per view or checkout, without attributing a different offer', ()=>{
    const f = fixture(tag);
    f.run(functionText(worker,'googleMeasurementHead'));
    f.run(functionText(worker,'renderSalesFunnelTrackingScript'));
    f.render('googleMeasurementHead',{});
    f.render('renderSalesFunnelTrackingScript',{},{
      pageType:'software_build_detail',offerId:'report',offerName:'Software Report',
      offerValue:2400,checkoutCancelled:true,
    });
    f.ready.forEach(fn=>fn());
    f.clicks.forEach(fn=>fn());
    const events = tag ? f.dataLayer.filter(e=>e.ecommerce).map(e=>[e.event,e.ecommerce]) :
      f.sent.filter(e=>e[2].items).map(e=>e.slice(1));
    assert.deepEqual(events.map(e=>e[0]),['view_item','begin_checkout']);
    for(const [name,fields] of events){
      assert.equal(fields.currency,'USD');
      assert.equal(fields.value,24);
      assert.deepEqual(JSON.parse(JSON.stringify(fields.items)),[
        {item_id:'report',item_name:'Software Report',price:24,quantity:1},
      ]);
      assert.deepEqual(f.logged.find(e=>e.eventName===name).properties.items,JSON.parse(JSON.stringify(fields.items)));
    }
    assert.equal(f.logged.find(e=>e.eventName==='select_offer').properties.offer_name,'Launch Kit');
    assert.equal(f.logged.find(e=>e.eventName==='checkout_cancelled').properties.items,undefined);
    assert.equal(f.logged.some(e=>e.eventName==='purchase'),false);
    assert.equal(f.dataLayer.filter(e=>e.event==='view_item').length,tag ? 1 : 0);
    if(tag) assert.equal(f.sent.length,0);
  });
  test(mode + ' keeps the Launch Kit SKU and amount on pricing views', ()=>{
    const f = fixture(tag);
    f.run(functionText(site,'ecommercePayload'));
    f.run(functionText(site,'renderViewItemTracking'));
    f.run(extract(site,'window.agentidTrackEvent = async function','function trackScrollDepth()'));
    f.render('renderViewItemTracking',{id:'ai_agent_launch_kit',name:'AI Agent Launch Kit',price:2900});
    f.ready.forEach(fn=>fn());
    assert.equal(f.logged.length,1);
    assert.equal(f.dataLayer.filter(e=>e.event==='view_item').length,tag ? 1 : 0);
    assert.equal(f.sent.length,tag ? 0 : 1);
    const event = tag ? f.dataLayer.find(e=>e.event==='view_item').ecommerce : f.sent[0][2];
    assert.equal(event.items[0].item_id,'ai_agent_launch_kit');
    assert.equal(event.items[0].quantity,1);
    assert.equal(event.items[0].price,29);
  });
}
test('a checkout query string cannot send a purchase',()=>{
  assert.doesNotMatch(worker,/renderGooglePurchaseTrackingScript|agentidTrackGoogleEvent\(data\.type \|\| "purchase"/);
  assert.match(worker,/await window\.agentidTrackVerifiedPurchase\(result\.purchase\)/);
});
