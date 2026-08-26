import type { Lang } from "./i18n";

const en = `Compound interest is when the return itself starts to earn a return.

Simple interest counts profit only on the original sum. You put in 100, the rate is 10% a year — every year you get 10. After ten years you have 200.

Compound interest adds the profit to the base each period. In year one you also get +10, and the base becomes 110. In year two, 10% is counted on 110, which is 11, and the base is 121. Then 133.1. And so on. The formula: end = start × (1 + rate) ^ number of periods.

Why the growth speeds up: each new piece of profit becomes a worker of its own. It is a snowball not because of magic, but because the base keeps getting larger. The more often it compounds (year, month, day), the slightly higher the total for the same nominal rate — because profit starts working earlier.

The other side is debt. A credit card with compound interest is the same machine running against you: unpaid interest joins the debt, and interest is charged on that too.

Two practical facts. First: time beats a heroic deposit at the end. Ten years with a small start often beats a large deposit over two years, because the exponent in the formula is the years. Second: a small gap in rates (8% versus 10%) looks tiny, and on a long stretch it is huge, because it is raised to a power, not added.

A common mistake: treating “percent a year” as a linear add-on. 10% a year for ten years is not +100%. It is almost +160% if the interest is compound and it compounds once a year.`;

const uk = `Складний відсоток — це коли сам дохід починає приносити дохід.

Простий відсоток рахує прибуток лише від початкової суми. Поклав 100, ставка 10% на рік — щороку отримуєш 10. За десять років у тебе 200.

Складний відсоток кожного періоду додає прибуток до бази. Першого року теж +10, і база стає 110. Другого року 10% рахують уже від 110, це 11, база 121. Потім 133.1. І так далі. Формула: підсумок = старт × (1 + ставка)^число періодів.

Чому ріст прискорюється: кожен новий шматок прибутку сам стає «працівником». Снігова куля не тому що магія, а тому що база весь час більша. Що частіша капіталізація (рік, місяць, день), то трохи вищий підсумок за те саме номінальне число відсотків — бо прибуток раніше починає працювати.

Зворотний бік — борг. Кредитна картка зі складним відсотком працює тією самою машиною проти тебе: несплачені відсотки входять у борг, і на них знову капають відсотки.

Два практичні наслідки. Перше: час важливіший за героїчний внесок наприкінці. Десять років із невеликим стартом часто б'ють великий внесок за два роки, бо степінь у формулі — це роки. Друге: різниця ставок здається дрібною (8% проти 10%), а на довгій дистанції вона величезна, бо підноситься до степеня, а не додається.

Помилка, яку роблять часто: дивитися на «скільки відсотків на рік» як на лінійну добавку. 10% річних десять років — це не +100%, а майже +160%, якщо відсоток складний і капіталізація щорічна.`;

const ru = `Сложный процент — это когда доход сам начинает приносить доход.

Простой процент считает прибыль только от исходной суммы. Положил 100, ставка 10% в год — каждый год получаешь 10. Через десять лет у тебя 200.

Сложный процент каждый период прибавляет прибыль к базе. В первый год тоже +10, и база становится 110. Во второй год 10% считаются уже от 110, это 11, база 121. Потом 133.1. И так дальше. Формула: итог = старт × (1 + ставка)^число периодов.

Почему рост ускоряется: каждый новый кусок прибыли сам становится «работником». Снежный ком не потому что магия, а потому что база всё время больше. Чем чаще капитализация (год, месяц, день), тем чуть выше итог за то же номинальное число процентов — потому что прибыль раньше начинает работать.

Обратная сторона — долг. Кредитная карта со сложным процентом работает той же машиной против тебя: неуплаченные проценты входят в долг и на них снова капают проценты.

Два практических следствия. Первое: время важнее героического взноса в конце. Десять лет с небольшим стартом часто бьют большой взнос за два года, потому что степень в формуле — это годы. Второе: разница ставок кажется мелкой (8% против 10%), а на длинной дистанции она огромна, потому что возводится в степень, а не складывается.

Ошибка, которую делают часто: смотреть на «сколько процентов в год» как на линейную добавку. 10% годовых десять лет — это не +100%, а почти +160%, если процент сложный и капитализация ежегодная.`;

export const DEMO: Record<Lang, string> = { en, uk, ru };
