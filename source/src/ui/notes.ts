import {contest,btn,cap,l,tab,icon} from './print';
export const shelf=()=>[
 {at:10,year:'1821',name:l('Стройка','Construction'),short:l('Открылись на семь месяцев позже.','Seven months late.'),
 quote:'Inaugurée le 16 août 1821 avec sept mois de retard…',
 translation:l('Открытие состоялось 16 августа 1821 года с опозданием на семь месяцев. Часть каркаса и столярных изделий перенесли из прежнего театра.','The house opened on 16 August 1821, seven months late. Timbers and joinery from the previous theatre were used again.'),
 limit:l('Причины задержки нельзя приписать нашему плотнику. Все дополнительные дни считаются от этой даты.','Our carpenter cannot be blamed for that delay. Extra days in the experiment start on that date.'),
 source:'Opéra national de Paris · Salle Le Peletier',href:'https://www.operadeparis.fr/apropos/histoire/salle-le-peletier'},
 {at:55,year:'1855',name:l('Проём сцены','The opening'),short:l('«Берегитесь пожара!»','“Beware of fire!”'),
 quote:'…gare l’incendie ! il serait effroyable.',
 translation:l('«Берегитесь пожара! Он был бы ужасен». Кастиль-Блаз опасался, что пламя охватит весь квартал.','“Beware of fire! It would be terrible.” Castil-Blaze feared the flames could engulf the entire neighbourhood.'),
 limit:l('Это мнение современника. По нему нельзя установить, как был устроен проём в ночь пожара.','A contemporary opinion. It cannot tell us exactly what was fitted across the opening on the night of the fire.'),
 source:'Castil-Blaze · L’Académie impériale de musique · II · 1855 · p. 172',href:'https://archive.org/download/lacadmieimpr02cast/lacadmieimpr02cast.pdf#page=180'},
 {at:65,year:'1857',name:l('Сажа и игла','The needle'),short:l('Удар можно нарисовать.','A knock can be drawn.'),
 quote:'…écrire et dessiner par le son',
 translation:l('«Писать и рисовать при помощи звука». Мембрана фоноавтографа двигала остриём по саже. Прибор оставлял рисунок, но не воспроизводил голос.','“To write and draw by means of sound.” On a phonautograph, the diaphragm drove a stylus across soot. It drew a trace and could not play a voice back.'),
 limit:l('Прибор в этом театре — вымысел. Образца звучания зала у нас нет.','Using the machine here is fictional. No original recording of this room is used.'),
 source:'Édouard-Léon Scott de Martinville · 25.03.1857 · INPI 1BB31470',href:'https://www.napoleon.org/histoire-des-2-empires/objets/phonautographe-dedouard-leon-scott-de-martinville/'},
 {at:88,year:'1860',name:l('Розетка','The rosette'),short:l('Сверху слышно суфлёра.','Even here, the prompter.'),
 quote:'…les paroles du souffleur venaient très-souvent jusqu’à moi…',
 translation:l('«Слова суфлёра очень часто долетали до меня». Эмиль Трела слушал спектакль у розетки над люстрой. Отдельно он предлагал мысленно окрасить воздух над публикой.','“The prompter’s words very often reached me.” Émile Trélat heard him from the rosette. Separately, Trélat imagined colouring the air flowing over the audience.'),
 limit:l('Слышимость голоса не устанавливает путь дыма. Светлые стрелки на разрезе показывают гипотезу.','Hearing a voice does not establish a smoke path. The arrows on the section illustrate a hypothesis.'),
 source:'Émile Trélat · Le Théâtre et l’architecte · 1860 · pp. 52–54, 60–61',href:'https://archive.org/download/lethatreetlarch00trgoog/lethatreetlarch00trgoog.pdf#page=74'},
 {at:113.06,year:'1873',name:l('Оркестр','The orchestra'),short:l('Около 00:30. Дым в зале.','About 00:30. Smoke in the hall.'),
 quote:'…une fumée assez intense, il est vrai, mais qui m’a permis d’arriver jusqu’à l’orchestre des musiciens.',
 translation:l('«Дым был довольно густым, но я всё же смог дойти до оркестра». Ночь с 28 на 29 октября. В зале уже нет публики.','“The smoke was quite thick, yet I managed to reach the orchestra.” The night of 28–29 October. The audience had gone.'),
 limit:l('Это воспоминание очевидца. Оно не задаёт безопасный интервал, концентрацию или точную минуту обрушения.','One eyewitness. His account fixes neither a safe interval, a concentration nor the exact time of collapse.'),
 source:'Lanet · L’Illustration · № 1602 · 08.11.1873',href:'https://www.gutenberg.org/files/47680/47680-h/47680-h.htm'},
 {at:142,year:'1873',name:l('Библиотека','The library'),short:l('Свидетельство о библиотеке','The library account'),
 quote:'La bibliothèque a pu être sauvée par les soins de M. Nuitter.',
 translation:l('«Благодаря усилиям господина Нюиттера библиотеку удалось спасти». Архивы вывезли ещё за полгода до пожара.','“The library could be saved thanks to M. Nuitter.” The archives had been transferred six months earlier.'),
 limit:l('Библиотека уцелела в служебном крыле со стороны улицы Друо. Мы не знаем, на каком этаже. Комната и вещи на столе придуманы. В опытах игрока судьба книг не меняется.','The library survived in the administrative wing on rue Drouot. Its floor is unknown. We imagined the room and the things on the desk. The fate of the books stays the same in every trial.'),
 source:'Revue et Gazette musicale de Paris · Incendie de l’Opéra · 02.11.1873',href:'https://artlyrique.fr/dicos/Opera%20Le%20Peletier.html'},
 {at:166,year:'1908',name:l('Другой театр','Another stage'),short:l('А что за занавесом?','Beyond the curtain'),
 quote:'…the actual damage was confined by the curtain chiefly to the stage itself.',
 translation:l('В Друри-Лейн в Лондоне основные повреждения пришлись на сцену. Поведение занавеса обсуждалось в прессе.','At Drury Lane in London, the stage sustained most of the damage. Newspapers discussed the role of the curtain.'),
 limit:l('Другой театр и другие обстоятельства. Такой механизм в Ле-Пелетье — допущение. Это сравнение не доказывает его эффективность.','Another theatre, other conditions. Our mechanism at Le Peletier is hypothetical. The comparison cannot demonstrate its effectiveness.'),
 source:'Waipawa Mail · Drury Lane · 01.08.1908',href:'https://paperspast.natlib.govt.nz/newspapers/WAIPM19080801.2.38'}
];
export function noteAt(t:number){
 const i=shelf().filter(s=>s.at<=t).length-1;
 return i>=0&&t<shelf()[i].at+[8,7,9,10,9,9,10][i]?i:-1
}
export function notebook(index:number,limit:number,unlocked:boolean,read:Set<number>){
 const leaves=shelf(),page=leaves[index];
 const max=unlocked?6:Math.max(0,leaves.filter(p=>p.at<=limit).length-1);
 return '<div class="leaves">'+cap(l('Семейная тетрадь','Family notebook')+' &nbsp; / &nbsp; '+String(index+1).padStart(2,'0'))+
 '<div class="index">'+leaves.slice(0,max+1).map((n,j)=>tab('leaf:'+j,(read.has(j)?'· ':'')+n.name,index===j)).join('')+'</div>'+
 '<article class="leaf">'+cap((index===6?l('Аналогия','Analogy'):l('Свидетельство','Evidence'))+' &nbsp; · &nbsp; '+page.year)+
 '<h2>'+page.short+'</h2><p>'+page.translation+'</p><blockquote lang="'+(index===6?'en':'fr')+'">'+page.quote+'</blockquote>'+
 '<a target="_blank" rel="noopener noreferrer" href="'+page.href+'">'+page.source+' ↗</a>'+
 '<p class="limit">'+page.limit+'</p>'+(index===1&&unlocked?'<p class="pencil">'+l('До пожара оставалось 18 лет. Что, если провести эту линию иначе?','Eighteen years before the fire. What if we move this line?')+'</p>':'')+
 (index===3?'<aside class="prompter">'+(contest?'':'<span lang="fr">« La main sur la rampe… Attendez le troisième coup. »</span><br>')+'<small>'+l('«Руку на поручень… Ждите третьего удара». Реплика придумана для игры.','“Hand on the rail… Wait for the third knock.” A line invented for this work.')+'</small><br>'+btn('promptVoice',icon('sound')+l('Включить звук и услышать суфлёра','Enable audio and hear the prompter'),'under')+'</aside>':'')+
 (unlocked?btn('version',icon('pen')+l('Моя версия','My revision'),'action ink'):'')+'</article></div>'
}
