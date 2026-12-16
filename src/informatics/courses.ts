import { informaticsEge } from '../exam-outlines.ts';
import { createGroups, examRegistry } from '../subject-bank.ts';
import { egeInfoGroupTitle, egeInfoTasks } from './bank-ege.ts';
import { practicalGroups, practicalLessons, practicalTasks, practicalTitles } from './bank-practical.ts';
import { foundationTasks, foundationGroups } from './bank-foundations.ts';
import { algorithmTasks, algorithmGroups } from './bank-algorithms.ts';
import { networkTasks, networkGroups } from './bank-network.ts';
import type { InformaticsCourse, InformaticsTask } from './model.ts';
export const allInformaticsTasks: readonly InformaticsTask[] = [...foundationTasks, ...algorithmTasks, ...networkTasks,...practicalTasks,...egeInfoTasks];
const titles = ['Объём текстовой информации','Кодирование и декодирование','Логические выражения','Таблицы дорог и кратчайшие пути','Команды исполнителя','Программа с условием','Адреса в Интернете','Логика поисковых запросов','Пути в ориентированном графе','Системы счисления',...practicalTitles];
const pages: [string,string,string][][] = [
 [['Биты и байты','В этой модели все символы занимают одинаковое число бит. Сначала узнай число символов, затем умножь его на разрядность. В одном байте 8 бит.','8 бит = 1 байт; 16 бит = 2 байта.'],['Разделители тоже занимают место','При удалении слова из списка могут исчезнуть запятая и пробел. Их нужно учесть отдельно. При замене слова разделители могут сохраняться.','Убыло 9 байтов при 8 битах на символ: 9 − 2 = 7 букв.'],['Проверь результат','Найденная длина должна соответствовать ровно одному слову. При смене кодировки меняется объём каждого символа, а не их количество.','120 символов: 120 байт при 8 битах и 240 байт при 16 битах.']],
 [['Кодовая таблица','Каждой букве соответствует цепочка символов или цифр. Сообщение составлено соединением кодов без разделителей. Не меняй порядок знаков.','А → 0, Б → 10: АБ → 010.'],['Границы кодов','Если ни один код не является началом другого, чтение однозначно. Иначе короткий код нельзя выбирать автоматически: проверь все разбиения и ограничения условия.','Условие «буквы не повторяются» помогает отбросить лишние варианты.'],['Контроль расшифровки','Заново закодируй найденное сообщение и сравни с исходной цепочкой целиком. Если спрашивают число букв, считай буквы, а не биты.','Три буквы могут иметь коды общей длиной семь знаков.']],
 [['Строгие границы','x > 5 не включает 5, x ≥ 5 включает. Для целых чисел x > 5 означает x ≥ 6. В заданиях диапазон x указан явно.','Наименьшее целое x при x > 8 равно 9.'],['НЕ, И, ИЛИ','НЕ меняет истинность. Для И нужны оба условия, для ИЛИ достаточно одного, включая случай, когда верны оба. Сначала учитывай скобки.','НЕ (x > 8) означает x ≤ 8.'],['Найди границы множества','Выпиши все целые решения, затем выбери минимум, максимум или их количество — именно то, что требуется. Для % найди остаток от деления.','Из 4, 6, 8: минимум 4, максимум 8, количество 3.']],
 [['Чтение матрицы','Строка и столбец задают два города. Число означает длину дороги, прочерк — её отсутствие. Нельзя проходить между городами только потому, что они стоят рядом в таблице.','А–Б = 3 и Б–В = 4 дают маршрут А–Б–В длиной 7.'],['Кратчайший путь','Путь из нескольких дорог может оказаться короче прямого. Складывай длины дорог, а не количество промежуточных городов.','Прямая дорога 10 км; две дороги по 3 км дают 6 км.'],['Ограничения маршрута','Удали запрещённые города. Для обязательного города разбей путь на участки. Если задано точное число дорог, отбирай маршруты по этому числу.','Три города в маршруте обычно означают две дороги.']],
 [['Программа — порядок команд','Цифры программы обозначают команды. После каждой команды полученное число становится входом для следующей.','Команды +2 и ×3: программа 12 переводит 4 в 18.'],['Обратный ход','Чтобы восстановить начало, иди от результата с конца программы и заменяй действие обратным. Порядок тоже разворачивается.','После ×3 было 18 → перед командой было 6.'],['Неизвестный параметр','Вырази результат через параметр или проверь допустимые целые значения. Подстановка должна согласоваться со всей программой.','Одной подходящей промежуточной операции недостаточно: проверь конечный результат.']],
 [['Запуски независимы','Каждая строка таблицы — отдельный запуск. Программа получает сначала s, затем t, и начинает с новой пары.','Значения из предыдущей строки не сохраняются.'],['Читаем Python','Строки с отступом относятся к if или else. Сравнение == проверяет равенство, а = присваивает значение. % даёт остаток от деления.','При s > 10 значение s = 10 условию не подходит.'],['Считаем нужные выводы','Уточни, спрашивают число запусков с YES или общее число строк YES. При двух независимых if в одном запуске возможны два вывода.','YES и NO — результаты программы, а не введённые данные.']],
 [['Адрес ресурса','Структура адреса: протокол, ://, имя сервера, путь к файлу, имя и расширение. Точка и косая черта выполняют разные роли.','https://school.ru/tasks/lesson.txt'],['Электронная почта','Почтовый адрес имеет вид имя@сервер. Поддомен — часть имени сервера. В таком адресе нет обязательного http://.','student@mail.school.ru'],['IPv4 и ответ','IPv4 состоит из четырёх десятичных октетов от 0 до 255. Проверяй все перестановки фрагментов и записывай их номера, если спрашивают номера.','256 не может быть октетом; трёх точек недостаточно без проверки чисел.']],
 [['Два запроса','Объединение содержит страницы хотя бы с одним словом, пересечение — с обоими. При сложении отдельных выдач пересечение учитывается дважды.','|A ∪ B| = |A| + |B| − |A ∩ B|.'],['Только одно слово','Для «только A» из A исключи пересечение. Для «ровно одного из двух» исключи пересечение из обеих выдач.','Ровно одно: A + B − 2AB.'],['Три слова','Сложи одиночные выдачи, вычти попарные пересечения и верни тройное. Уточняй, считается ли «ровно два» или «хотя бы два».','|A ∪ B ∪ C| = A + B + C − AB − AC − BC + ABC.']],
 [['Направления дорог','Стрелка разрешает движение только в одну сторону. Пересечение линий без кружка не создаёт нового города.','А → Б не означает, что разрешено Б → А.'],['Счёт путей','Положи F(А) = 1. Число путей в следующий город равно сумме значений его допустимых предшественников. Считай после обработки всех входящих вершин.','В город ведут пути от вершин со значениями 2 и 3: всего 5.'],['Обязательные и запрещённые города','Запрещённый город исключи из расчёта. Для обязательного отслеживай, был ли он посещён. При точном числе дорог учитывай ещё и длину пути в рёбрах.','Пути через две обязательные вершины должны выполнить оба условия.']],
 [['Позиционный вес','В системе с основанием b цифра справа имеет вес b⁰, следующая — b¹, затем b². Допустимые цифры меньше основания.','1011₂ = 8 + 2 + 1 = 11₁₀.'],['Обратный перевод','Для перевода десятичного числа дели его на основание, собирай остатки и читай их в обратном порядке.','13₁₀ = 1101₂.'],['Цифры и сравнение','Перед сравнением удобно перейти к десятичным значениям. Количество единиц и сумма цифр — разные величины. Ведущие нули в записи не добавляем.','В 1001₂ две единицы, четыре цифры и значение 9.']],
];
const groups={...foundationGroups,...algorithmGroups,...networkGroups,...practicalGroups};
const banks=examRegistry(allInformaticsTasks,'informatics');
const ogeCourses:InformaticsCourse[]=titles.map((title,i)=>({id:`informatics-oge-${i+1}`,number:i+1,title,tasks:banks[`informatics-oge-${i+1}`],groups:groups[i+1].map((title,j)=>({number:j+1,title})),lesson:i<10?pages[i].map(([title,text,example])=>({title,text,example})):practicalLessons[i-10]}));
const egeCourses:InformaticsCourse[]=informaticsEge.map(([title,focus],i)=>{
 const number=i+1,id=`informatics-ege-${number}` as const,tasks=banks[id],sample=tasks[0];
 return {id,number,title,groups:createGroups(g=>egeInfoGroupTitle(number,g)),tasks,lesson:[
  {title,text:focus,example:sample.steps[0]},
  {title:'Как построить решение',text:sample.steps[1],example:sample.practical?.files?'Открой файл из условия и проверь реальные данные.':'Проверь ход решения на маленьком примере.'},
  {title:'Запиши результат',text:'Ответ нужен ровно в том виде, который указан под заданием. Если чисел несколько, порядок имеет значение.',example:sample.format},
 ]};
});
export const informaticsCourses:readonly InformaticsCourse[]=[...ogeCourses,...egeCourses];
const tasks=new Map(allInformaticsTasks.map(t=>[t.id,t]));
export const informaticsTask=(id:string)=>tasks.get(id);
export const informaticsCourse=(id:unknown)=>typeof id==='string'?informaticsCourses.find(c=>c.id===id):undefined;
export const informaticsTaskCourse=(id:string)=>{const t=tasks.get(id);return t?informaticsCourse(`informatics-${t.exam??'oge'}-${t.number}`):undefined;};
const entries = (s:string) => s.trim().split(/[;\s]+/);
const cleanInt = (s:string) => s.replace('−','-').replace(/^\+/,'').replace(/^(-?)0+(?=\d)/,'$1').replace(/^-0$/,'0');
const normalized = (s:string) => s.normalize('NFC').toLocaleUpperCase('ru-RU').replaceAll('Ё','Е').replace(/\s/g,'');
export const informaticsAnswer=(task:InformaticsTask,_options?:readonly string[])=>task.answer;
export function validInformaticsInput(task: InformaticsTask, input: unknown): input is string {
 if (typeof input !== 'string' || input.length > (task.kind === 'pair' ? 256 : 80)) return false;
 switch (task.kind) {
  case 'written': return false;
  case 'number': return (task.exam === 'ege' ? /^[−+-]?\d{0,18}$/ : /^\d{0,10}$/).test(input);
  case 'pair': return /^[+−0-9.,;\s-]*$/.test(input);
  case 'text': return /^[\p{L}\d\s]*$/u.test(input);
 }
}
export function informaticsReady(task: InformaticsTask, input: unknown): input is string {
 if (!validInformaticsInput(task,input)) return false;
 if (task.kind === 'pair') {
  const values = entries(input);
  return values.length === entries(task.answer).length && values.every(v => /^[−+-]?\d+$/.test(v));
 }
 return task.kind === 'number' ? /^[−+-]?\d+$/.test(input) : normalized(input).length > 0;
}
export function informaticsCorrect(task: InformaticsTask, input: string, _options: readonly string[] = []) {
 if (!informaticsReady(task,input)) return false;
 if (task.kind === 'number') return cleanInt(input) === cleanInt(task.answer);
 if (task.kind === 'pair') {
  const expected = entries(task.answer);
  return entries(input).every((v,i) => cleanInt(v) === cleanInt(expected[i]));
 }
 return normalized(input) === normalized(task.answer);
}
