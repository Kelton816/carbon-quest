import React from 'react';
import { SceneId, ZoneDefinition } from '../../types';

interface Props { sceneId: SceneId; zone: ZoneDefinition; }

const WindowGrid: React.FC<{ x: number; y: number; count?: number; color?: string }> = ({ x, y, count = 5, color = '#b9e5e7' }) => (
  <g fill={color} stroke="#477580" strokeWidth="2">
    {Array.from({ length: count }, (_, i) => <rect key={i} x={x + i * 39} y={y} width="27" height="31" rx="3" />)}
  </g>
);

const Tree: React.FC<{ x: number; y: number; scale?: number }> = ({ x, y, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M-4 0h8v28h-8z" fill="#8b6545" />
    <circle cx="0" cy="-7" r="20" fill="#4e9b69" /><circle cx="-12" cy="1" r="13" fill="#65b77b" /><circle cx="12" cy="3" r="12" fill="#37875c" />
  </g>
);

const Vehicle: React.FC<{ x: number; y: number; color: string; scale?: number }> = ({ x, y, color, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M0 18 8 3q2-4 8-4h31q6 0 10 6l8 13v14H0z" fill={color} stroke="#344c50" strokeWidth="2" />
    <path d="m13 4-5 12h22V2H17q-3 0-4 2m21-2v14h26l-7-11q-1-3-5-3z" fill="#bfe9ed" stroke="#42656a" strokeWidth="1.5" />
    <circle cx="14" cy="32" r="6" fill="#344047" /><circle cx="51" cy="32" r="6" fill="#344047" />
  </g>
);

const FactoryScene: React.FC<{ zoneId: string }> = ({ zoneId }) => {
  switch (zoneId) {
    case 'f_production': return <g>
      <path d="M194 281V151l135-67 114 67 109-65 137 66v129z" fill="#e9f2ee" stroke="#48666a" strokeWidth="4" />
      <path d="M194 151 329 84v29l114 60 109-65v30l137 65v78H194z" fill="#5c7b7b" />
      <path d="M221 166 329 112l91 47v53H221z" fill="#d8ece7" /><path d="M444 169 552 105l107 52v55H444z" fill="#d8ece7" />
      <WindowGrid x={235} y={164} count={3} /><WindowGrid x={461} y={163} count={4} />
      <path d="M226 225h172v56H226zM431 220h195v61H431z" fill="#cad7ce" stroke="#647b79" strokeWidth="3" />
      <g fill="#51646a" stroke="#334b50" strokeWidth="2"><rect x="252" y="227" width="50" height="52" rx="4"/><rect x="321" y="227" width="50" height="52" rx="4"/><rect x="458" y="223" width="52" height="57" rx="4"/><rect x="528" y="223" width="74" height="57" rx="4"/></g>
      <g fill="#62c9b1"><rect x="266" y="238" width="21" height="28" rx="3"/><rect x="336" y="238" width="20" height="28" rx="3"/><rect x="473" y="236" width="22" height="31" rx="3"/></g>
      <path d="M205 286h456" stroke="#e3bb51" strokeWidth="5" strokeDasharray="18 11" />
    </g>;
    case 'f_boiler': return <g>
      <path d="M240 286V177l164-76 144 65v120z" fill="#dbcbb5" stroke="#725d4d" strokeWidth="4" /><path d="m240 177 164-76 144 65-164 78z" fill="#9e6e51" />
      <rect x="283" y="185" width="117" height="101" rx="14" fill="#687b78" stroke="#354f50" strokeWidth="4"/><ellipse cx="341" cy="186" rx="58" ry="13" fill="#aabcb4" stroke="#354f50" strokeWidth="4"/><path d="M300 222h81m-81 23h81m-81 23h81" stroke="#d3bc81" strokeWidth="5" />
      <path d="M452 164V54h49v133" fill="#cf775a" stroke="#724d43" strokeWidth="4"/><path d="M445 57h63l-8-20h-47z" fill="#71574e"/><path d="M466 36q-18-19 0-34m16 35q-16-18 1-33" fill="none" stroke="#d7e3db" strokeWidth="8" strokeLinecap="round" opacity=".8" />
      <rect x="530" y="227" width="93" height="54" rx="8" fill="#5f7472" stroke="#344f51" strokeWidth="4"/><rect x="544" y="239" width="27" height="18" rx="3" fill="#a9d7cc"/><circle cx="593" cy="255" r="13" fill="#394b4c" />
      <path d="M402 212h42v-27h20v50h-61m-153 51h386" fill="none" stroke="#d7984f" strokeWidth="9" strokeLinejoin="round" />
    </g>;
    case 'f_hvac': case 's_hvac': return <g>
      <path d="M238 283V190l75-42 75 42v93z" fill="#e6eeea" stroke="#4c6b6d" strokeWidth="4"/><path d="m238 190 75-42 75 42-75 42z" fill="#668488"/>
      {[0,1,2].map((i) => <g key={i} transform={`translate(${276+i*77} 226)`}><rect x="0" y="0" width="60" height="56" rx="8" fill="#f2f6f2" stroke="#60797a" strokeWidth="3"/><circle cx="30" cy="26" r="19" fill="#b6d4d0" stroke="#587376" strokeWidth="3"/><path d="M30 8q14 13 0 18Q16 21 30 8m18 18q-12 13-18 0 8-13 18 0m-18 0q-14 13 0 18 14-7 0-18" fill="#6f9794"/></g>)}
      <path d="M319 147v-34h157v40m-157-18h-53v50m210-24h78v74" fill="none" stroke="#d68c48" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
      <rect x="500" y="180" width="91" height="66" rx="13" fill="#c4d7ce" stroke="#547174" strokeWidth="4"/><path d="M511 192h69m-69 17h69m-69 17h69" stroke="#779b96" strokeWidth="4"/>
      <path d="M223 285h408" stroke="#ebb84d" strokeWidth="5" strokeDasharray="19 12"/>
    </g>;
    case 'f_warehouse': return <g>
      <path d="M202 282V165l208-99 221 99v117z" fill="#d8e5df" stroke="#526d6b" strokeWidth="4"/><path d="m202 165 208-99 221 99-209 61z" fill="#698887"/>
      <path d="M235 177 410 97l177 80v26l-177 53-175-53z" fill="#f1bd68"/><path d="M240 202h153v78H240zM420 202h151v78H420z" fill="#728b88" stroke="#536967" strokeWidth="3"/>
      <path d="M254 211h124v69H254zm180 0h121v69H434z" fill="#546c6b"/><path d="M265 222h102v5H265zm0 13h102v5H265zm180-13h98v5h-98zm0 13h98v5h-98z" fill="#d3b571"/>
      <g fill="#b78452" stroke="#795d42" strokeWidth="2"><path d="M246 280v-27h34v27zm36 0v-40h36v40zm38 0v-32h35v32z"/><path d="M480 280v-27h34v27zm36 0v-40h36v40z"/></g>
      <Vehicle x={585} y={257} color="#e4a449" scale={.78}/><path d="M597 257v-29h29v29m-29-15h29" fill="none" stroke="#425759" strokeWidth="4"/>
    </g>;
    case 'f_office': case 's_admin': return <g>
      <path d="M299 282V116h256v166z" fill="#e4eee8" stroke="#536f6d" strokeWidth="4"/><path d="M280 117h294l-26-26H306z" fill="#557978"/><path d="M317 139h220v119H317z" fill="#d4e8e1"/>
      {[0,1,2].map((row) => <WindowGrid key={row} x={330} y={145+row*36} count={5} color="#8fc6c3"/>)}
      <rect x="399" y="235" width="58" height="47" fill="#688b83"/><path d="M428 235v47" stroke="#dce8dd" strokeWidth="3"/>
      <path d="M302 282h250" stroke="#e4b958" strokeWidth="4"/><Tree x={255} y={278} scale={1.15}/><Tree x={602} y={278} scale={1.1}/>
      <path d="M299 282h256" stroke="#6fa376" strokeWidth="9"/>
    </g>;
    case 'f_parking': case 's_parking': return <g>
      <path d="M198 279h470l-76-84H270z" fill="#728587" stroke="#4c6264" strokeWidth="3"/><path d="m249 250 35-42m56 53 34-49m78 50 35-48m80 47 35-44" stroke="#f1d780" strokeWidth="5" strokeDasharray="13 8"/>
      <Vehicle x={270} y={220} color="#56a58a"/><Vehicle x={410} y={216} color="#e4a24f"/><Vehicle x={546} y={216} color="#6889b9"/>
      <path d="M206 189h80v15h-80z" fill="#e6eee7" stroke="#607979" strokeWidth="3"/><path d="M214 179h64l-10-20h-44z" fill="#567975"/><path d="M244 159v-28" stroke="#5e746f" strokeWidth="4"/>
      <Tree x={671} y={266} scale={1.1}/>
    </g>;
    default: return <g>
      <path d="M230 281V193l180-98 190 98v88z" fill="#e3eae0" stroke="#586d62" strokeWidth="4"/><path d="m230 193 180-98 190 98-180 61z" fill="#738c70"/>
      <rect x="271" y="211" width="102" height="67" rx="7" fill="#6b8980"/><rect x="386" y="211" width="102" height="67" rx="7" fill="#6b8980"/>
      <path d="M283 223h78m-78 16h78m-78 16h78" stroke="#bbd6bb" strokeWidth="5"/><path d="M398 223h78m-78 16h78m-78 16h78" stroke="#bbd6bb" strokeWidth="5"/>
      <g><rect x="535" y="231" width="51" height="48" rx="5" fill="#e2ac4f"/><rect x="593" y="239" width="51" height="40" rx="5" fill="#65a989"/><path d="M545 243h31m-31 12h31m-31 12h31" stroke="#f7e7bd" strokeWidth="3"/><path d="M603 250h31m-31 12h31" stroke="#e2f1d8" strokeWidth="3"/></g>
      <path d="M204 286h455" stroke="#74a578" strokeWidth="12"/><Tree x={215} y={275}/><Tree x={671} y={274}/>
    </g>;
  }
};

const CampusScene: React.FC<{ zoneId: string }> = ({ zoneId }) => {
  if (zoneId === 's_hvac') return <FactoryScene zoneId="s_hvac" />;
  if (zoneId === 's_parking') return <FactoryScene zoneId="s_parking" />;
  if (zoneId === 's_waste') return <g>
    <path d="M246 280V176l167-82 174 82v104z" fill="#e0eae0" stroke="#526c60" strokeWidth="4"/><path d="m246 176 167-82 174 82-174 54z" fill="#638369"/><path d="M281 205h123v74H281zM426 205h124v74H426z" fill="#728a7e"/>
    <path d="M294 218h97v61h-97zm145 0h96v61h-96z" fill="#526b61"/><path d="M304 232h77m-77 14h77m-77 14h77m-77 14h77" stroke="#b7d6bf" strokeWidth="4"/><path d="M454 232h78m-78 14h78m-78 14h78m-78 14h78" stroke="#d2dfba" strokeWidth="4"/>
    <g><rect x="562" y="235" width="47" height="47" rx="7" fill="#63ae83"/><rect x="616" y="235" width="47" height="47" rx="7" fill="#e5ac4c"/><path d="M574 248h24m-24 10h24m-24 10h24m30-20h24m-24 10h24m-24 10h24" stroke="#fff" strokeWidth="3"/></g>
    <Tree x={224} y={275}/><Tree x={680} y={273}/>
  </g>;

  switch (zoneId) {
    case 's_teaching': return <g>
      <path d="M254 284V157l165-79 190 79v127z" fill="#e6eee9" stroke="#536c68" strokeWidth="4"/><path d="m254 157 165-79 190 79v26l-190-53-165 53z" fill="#5d8490"/>
      <path d="M287 179h322v80H287z" fill="#d4e8e4"/><WindowGrid x={302} y={190} count={7} color="#8ec5c5"/>
      <path d="M394 224h75v59h-75z" fill="#6c8c83"/><path d="M419 224v59m27-59v59" stroke="#cfe5d8" strokeWidth="3"/><circle cx="419" cy="124" r="17" fill="#f0d278" stroke="#586f69" strokeWidth="3"/>
      <path d="M234 286h430" stroke="#78a978" strokeWidth="12"/><Tree x={221} y={273}/><Tree x={679} y={273}/><path d="M467 283v-30q22-27 44 0v30" fill="#d8c295" stroke="#61716b" strokeWidth="3"/>
    </g>;
    case 's_admin': return <FactoryScene zoneId="s_admin" />;
    case 's_library': return <g>
      <path d="M257 282V163l165-77 217 77v119z" fill="#dce9e5" stroke="#4e6c68" strokeWidth="4"/><path d="m257 163 165-77 217 77v25l-217-47-165 47z" fill="#596f83"/>
      <path d="M287 188h322v89H287z" fill="#a9d5d0" stroke="#607c78" strokeWidth="3"/><path d="M301 199v70m44-70v70m44-70v70m44-70v70m44-70v70m44-70v70m44-70v70" stroke="#e9f1e7" strokeWidth="5"/>
      <g fill="#d6b879"><rect x="311" y="219" width="26" height="49"/><rect x="354" y="211" width="25" height="57"/><rect x="398" y="225" width="25" height="43"/><rect x="444" y="211" width="25" height="57"/><rect x="488" y="219" width="25" height="49"/><rect x="533" y="211" width="25" height="57"/></g>
      <Tree x={226} y={276}/><Tree x={669} y={276}/><path d="M271 284h354" stroke="#7da774" strokeWidth="10"/>
    </g>;
    case 's_dormitory': return <g>
      <path d="M315 283V85h206v198z" fill="#e3ece5" stroke="#526b65" strokeWidth="4"/><path d="M299 87h237l-18-23H320z" fill="#bf925c"/><path d="M336 107h164v158H336z" fill="#c8ded6"/>
      {[0,1,2,3].map((row) => <g key={row}><WindowGrid x={349} y={116+row*35} count={4} color="#84b9bb"/><path d={`M343 ${146+row*35}h151`} stroke="#e3c483" strokeWidth="3"/></g>)}
      <path d="M396 237h48v46h-48z" fill="#627f75"/><Tree x={277} y={274}/><Tree x={563} y={274}/><path d="M291 285h252" stroke="#75a773" strokeWidth="10"/>
    </g>;
    case 's_cafeteria': return <g>
      <path d="M248 284V165l168-82 188 82v119z" fill="#e8e8d9" stroke="#6a6b58" strokeWidth="4"/><path d="m248 165 168-82 188 82-188 52z" fill="#c7794d"/><path d="M281 190h270v83H281z" fill="#d5e8dd"/>
      <WindowGrid x={298} y={198} count={6} color="#a2cec3"/><path d="M388 230h70v54h-70z" fill="#7e8f78"/><path d="M380 228v-20h88v20m-76-20v-18h62v18" fill="none" stroke="#6a7164" strokeWidth="5"/>
      <path d="M487 157V99h27v66" fill="#7c8475" stroke="#545e55" strokeWidth="3"/><path d="M514 110h27" stroke="#545e55" strokeWidth="7"/>
      <path d="M239 286h420" stroke="#7da775" strokeWidth="11"/><circle cx="291" cy="283" r="10" fill="#af8552"/><circle cx="598" cy="283" r="10" fill="#af8552"/>
    </g>;
    default: return <g>
      <path d="M236 282V156l184-91 204 91v126z" fill="#e1ece4" stroke="#536d67" strokeWidth="4"/><path d="m236 156 184-91 204 91-204 59z" fill="#738d73"/>
      <path d="M268 183h304v91H268z" fill="#c5e0d7"/><WindowGrid x={284} y={195} count={6} color="#8fc3c3"/><path d="M382 232h68v51h-68z" fill="#738a79"/>
      <Tree x={218} y={276}/><Tree x={653} y={276}/><path d="M220 286h447" stroke="#78a873" strokeWidth="11"/>
    </g>;
  }
};

export const ZoneIllustration: React.FC<Props> = ({ sceneId, zone }) => {
  const id = zone.id.replace(/[^a-z0-9]/gi, '');
  const isFactory = sceneId === 'factory';
  return <div className={`zone-illustration ${isFactory ? 'factory-art' : 'campus-art'}`} role="img" aria-label={`${zone.name}場景插畫`}>
    <svg viewBox="0 0 900 390" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`sky-${id}`} x2="0" y2="1"><stop stopColor={isFactory ? '#b9d9dc' : '#bde3e2'}/><stop offset="1" stopColor={isFactory ? '#f1e7ce' : '#edf0d2'}/></linearGradient>
        <linearGradient id={`ground-${id}`} x2="0" y2="1"><stop stopColor={isFactory ? '#bbc4b5' : '#a9c78e'}/><stop offset="1" stopColor={isFactory ? '#8e9d8b' : '#7da777'}/></linearGradient>
        <filter id={`shadow-${id}`} x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="7"/></filter>
      </defs>
      <rect width="900" height="390" fill={`url(#sky-${id})`}/>
      <circle cx="748" cy="67" r="35" fill="#f7d88d" opacity=".82"/>
      <g fill="#fff" opacity=".53"><path d="M87 91q2-25 28-25 14-25 39-9 29-2 31 28 23 4 18 24H78q-9-14 9-18z"/><path d="M576 106q2-18 21-18 10-19 29-7 21-1 22 21 17 3 13 17H570q-7-10 6-13z"/></g>
      <path d="M0 222q115-52 217-11 115-65 245 9 108-57 238-2 96-47 200-2v92H0z" fill={isFactory ? '#94ada0' : '#80ad81'} opacity=".62"/>
      <path d="M0 254q126-40 241 2 134-54 263 0 119-44 227-5 93-31 169-3v142H0z" fill={`url(#ground-${id})`}/>
      <path d="M0 302q190-25 352 17 177-37 332-6 109-20 216-2v79H0z" fill={isFactory ? '#aeb5a3' : '#9bc187'} opacity=".8"/>
      <ellipse cx="450" cy="300" rx="274" ry="30" fill="#31494a" opacity=".2" filter={`url(#shadow-${id})`}/>
      {isFactory ? <g opacity=".34" fill="#587174"><path d="M40 243v-42h30v-34l66 33v43zM143 240v-48l56 27v21zM697 242v-38l52 22v16zM782 242v-57l76 35v22z"/></g> : <g opacity=".44"><Tree x={89} y={245} scale={1.3}/><Tree x={809} y={250} scale={1.35}/><Tree x={157} y={259} scale={.75}/><Tree x={742} y={258} scale={.78}/></g>}
      <path d="M50 333q160-28 311-1 198 38 433-3l57 61H39z" fill={isFactory ? '#87908b' : '#d4c8a4'} opacity=".9"/>
      <path d="M73 348q201-25 348 3 210 28 373-5" fill="none" stroke={isFactory ? '#e7d598' : '#f1e7c8'} strokeWidth="5" strokeDasharray="17 13" opacity=".9"/>
      {isFactory ? <FactoryScene zoneId={zone.id}/> : <CampusScene zoneId={zone.id}/>}
      {!isFactory && <g fill="#f7ecd1" opacity=".9"><circle cx="80" cy="322" r="3"/><circle cx="116" cy="328" r="3"/><circle cx="784" cy="326" r="3"/></g>}
      <path d="M0 379q210-22 423-2 255 23 477-3v16H0z" fill={isFactory ? '#617674' : '#5f865d'} opacity=".32"/>
    </svg>
  </div>;
};
