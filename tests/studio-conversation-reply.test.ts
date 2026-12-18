import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {ConversationReply} from '../frontend/app/(core)/(workspace)/app/studio/conversation/[projectId]/_components/ConversationReply';

test('creative replies render paragraphs, choices and copyable prompts without executing supplied markup or unsafe links', () => {
  const content = 'Here is **the direction**.\n\n- Soft daylight\n- Gentle movement\n\n1. Review the quote\n2. Create\n\n```text\nA quiet street at dawn.\n```\n\n[Models](https://maxvideoai.com/models) [unsafe](javascript:alert(1))\n\n<img src=x onerror=alert(1)>';
  const html = renderToStaticMarkup(React.createElement(ConversationReply,{text:content}));
  const doc = new JSDOM(html).window.document;
  assert.equal(doc.querySelector('strong')?.textContent,'the direction');
  assert.equal(doc.querySelectorAll('ul li').length,2);
  assert.equal(doc.querySelectorAll('ol li').length,2);
  assert.equal(doc.querySelector('pre code')?.textContent,'A quiet street at dawn.');
  assert.equal(doc.querySelector('a')?.getAttribute('href'),'https://maxvideoai.com/models');
  assert.equal(doc.querySelectorAll('a').length,1);
  assert.equal(doc.querySelectorAll('img,script,iframe').length,0);
  assert.ok(doc.body.textContent?.includes('<img src=x onerror=alert(1)>'));
});

test('a plain reply and interrupted formatting keep all user-visible text', () => {
  const html=renderToStaticMarkup(React.createElement(ConversationReply,{text:'Your prompt:\nKeep **this unfinished phrase\n\nUse `soft light`.'}));
  const doc=new JSDOM(html).window.document;
  assert.ok(doc.body.textContent?.includes('Keep **this unfinished phrase'));
  assert.equal(doc.querySelector('code')?.textContent,'soft light');
});

test('compact chat shows simple tables as labeled lines while preserving literal text and code', () => {
  const table = '| Piste | Début | Volume |\n|:---|---:|:---:|\n| **Voix** | 0 s | 100 % |\n| Musique | 0 s | 30 % |';
  const render = (text:string,compactTables=false)=>new JSDOM(renderToStaticMarkup(
    React.createElement(ConversationReply,{text,compactTables})
  )).window.document;
  assert.ok(render(table).body.textContent?.includes('|---:|'));
  const doc = render('Deux pistes.\n'+table+'\nLes plans restent identiques.',true);
  const items=doc.querySelectorAll('[data-milo-rows] li');
  assert.equal(items.length,2);
  assert.equal(items[0].textContent,'Piste Voix · Début 0 s · Volume 100 %');
  assert.equal(items[1].textContent,'Piste Musique · Début 0 s · Volume 30 %');
  assert.equal(doc.querySelector('strong')?.textContent,'Voix');
  assert.equal(doc.querySelectorAll('p').length,2);
  assert.equal(render('```\n'+table+'\n```',true).querySelector('pre code')?.textContent,table);
  assert.equal(render(table+' | extra |',true).querySelector('[data-milo-rows]'),null);
  const bad=render(table.replace('Musique','<img src=x onerror=alert(1)>'),true);
  assert.equal(bad.querySelector('img,script,iframe'),null);
  assert.match(bad.body.textContent??'',/img src=x/);
});

test('shot numbers survive paragraph breaks, skipped numbers and time ranges in a storyboard',()=>{
  const text='2. **0:15–0:25** Le rideau tombe.\n\n3. Les lumières reviennent.\n7. Écran noir.\n\n```\n9. Verbatim\n```';
  const doc=new JSDOM(renderToStaticMarkup(React.createElement(ConversationReply,{text,compactTables:true}))).window.document;
  const items=Array.from(doc.querySelectorAll('ol li'));
  assert.equal(items.length,3);
  assert.deepEqual(items.map(item=>item.getAttribute('value')),['2','3','7']);
  assert.equal(doc.querySelector('strong')?.textContent,'0:15–0:25');
  assert.equal(doc.querySelector('pre code')?.textContent,'9. Verbatim');
});
