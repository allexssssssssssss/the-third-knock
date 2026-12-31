import {roomOf,PLACES,type Room,type Measures,type Protection} from '../contracts';
type Translate=(ru:string,en:string)=>string;
export function roomNames(t:Translate){
 return {
  drape:{grand:t('Парадный','Full length'),short:t('Короткий','Short'),stored:t('Убран','Taken down')},
  seating:{velvet:t('Бархат','Velvet'),cane:t('Плетение','Cane'),oak:t('Дуб','Oak')},
  aisles:{centre:t('Центральный','Centre'),side:t('Боковые','Side aisles'),cross:t('Поперечный','Cross aisle')}
 }
}
export function measureName(k:Protection,on:boolean,t:Translate){
 if(k==='attic')return on?t('Стена на чердаке','Loft fire wall'):t('Общий чердак','Shared loft');
 if(k==='store')return on?t('Отдельный склад','Separate store'):t('При сцене','By the stage');
 return on?t('Насос и бак','Pump & tank'):t('Дежурная команда','Fire watch')
}
export function roomLines(i:Readonly<Partial<Room>&Measures>,t:Translate){
 if(i.period)return [
  [t('Декорации','Scenery'),measureName('store',!!i.store,t)],
  [t('Тушение','Firefighting'),measureName('water',!!i.water,t)],
  [t('Чердак','Loft'),measureName('attic',!!i.attic,t)]
 ];
 const r=roomOf(i),n=roomNames(t);
 return [
  [t('Сценический занавес','Stage drape'),n.drape[r.drape]],
  [t('Кресла партера','Stalls'),n.seating[r.seating]+' · '+PLACES[r.aisles]],
  [t('Проход','Aisle'),n.aisles[r.aisles]]
 ]
}
