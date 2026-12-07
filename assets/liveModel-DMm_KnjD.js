import{c as x}from"./index-D9tki0s_.js";/**
 * @license lucide-react v0.300.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const _=x("Activity",[["path",{d:"M22 12h-4l-3 9L9 3l-3 9H2",key:"d5dnw9"}]]);/**
 * @license lucide-react v0.300.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const P=x("BarChart3",[["path",{d:"M3 3v18h18",key:"1s2lah"}],["path",{d:"M18 17V9",key:"2bz60n"}],["path",{d:"M13 17V5",key:"1frdt8"}],["path",{d:"M8 17v-3",key:"17ska0"}]]);/**
 * @license lucide-react v0.300.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const B=x("Users",[["path",{d:"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",key:"1yyitq"}],["circle",{cx:"9",cy:"7",r:"4",key:"nufk8"}],["path",{d:"M22 21v-2a4 4 0 0 0-3-3.87",key:"kshegd"}],["path",{d:"M16 3.13a4 4 0 0 1 0 7.75",key:"1da9ce"}]]),f=94,S=.4,b=.72,A=1.18,T=3.2;function O(t,o=""){if(/HALFTIME/i.test(o))return 45;if(!t)return null;const s=String(t).match(/(\d+)'?\s*(?:\+\s*(\d+))?/);return s?Math.min(f+6,Number(s[1])+(s[2]?Number(s[2]):0)):null}const v=t=>t+S*t*t/(2*f),k=v(f);function G(t){const o=Math.max(0,Math.min(f,t??0));return Math.max(.004,(k-v(o))/k)}const M=[1];for(let t=1;t<=15;t++)M[t]=M[t-1]*t;const H=(t,o)=>Math.exp(-o)*o**t/M[t];function R(t,o,s,u){let e=0,n=0,m=0,y=t,h=o;for(let r=0;r<=10;r++){const i=H(r,s);for(let c=0;c<=10;c++){const l=i*H(c,u),p=t+r,d=o+c;p>d?e+=l:p===d?n+=l:m+=l}}y+=s,h+=u;const a=e+n+m;return{home:e/a,draw:n/a,away:m/a,expHome:y,expAway:h}}function E(t){const o=t.minute??0,s=G(o),u=1-s;let e=t.lambdaHome*s,n=t.lambdaAway*s;const m=t.homeReds||0,y=t.awayReds||0;e*=b**m*A**y,n*=b**y*A**m;const h=(p,d)=>{if(p==null||u<.15)return 1;const w=d*T*u,g=(p+3)/(w+3);return Math.min(1.35,Math.max(.75,1+.6*(g-1)))},a=h(t.homeSot,t.lambdaHome),r=h(t.awaySot,t.lambdaAway);e*=a,n*=r;const i=R(t.homeGoals||0,t.awayGoals||0,e,n),c=1-Math.exp(-(e+n)),l={home:Math.round(i.home*100),draw:Math.round(i.draw*100),away:0};return l.away=100-l.home-l.draw,{probs:{home:i.home,draw:i.draw,away:i.away},pct:l,remaining:{home:e,away:n},expectedFinal:{home:i.expHome,away:i.expAway},nextGoal:{home:e+n>0?e/(e+n)*c:0,away:e+n>0?n/(e+n)*c:0,none:1-c},statAdjust:{home:a,away:r},minute:o}}function D({lambdaHome:t,lambdaAway:o,events:s=[],homeId:u,upTo:e}){const n=a=>O(a.minute)??0,m=s.filter(a=>["goal","penaltyGoal","ownGoal","red"].includes(a.kind)).map(a=>({...a,at:n(a)})).sort((a,r)=>a.at-r.at),y=Math.max(0,Math.min(f,e??f)),h=[];for(let a=0;a<=y;a++){let r=0,i=0,c=0,l=0;for(const d of m){if(d.at>a)break;const w=String(d.teamId)===String(u);d.kind==="red"?w?c++:l++:w?r++:i++}const p=E({lambdaHome:t,lambdaAway:o,minute:a,homeGoals:r,awayGoals:i,homeReds:c,awayReds:l});h.push({minute:a,...p.probs})}return{points:h,markers:m}}export{_ as A,P as B,B as U,E as l,O as p,D as w};
