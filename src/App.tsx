import { useEffect, useMemo, useState } from "react";
import { DEMO } from "./demo";
import { step, status as apiStatus, testKey } from "./api";
import {
  addPage,
  getBook,
  getKey,
  getModel,
  setKey,
  setModel,
} from "./storage";
import {
  MODELS,
  STEPS,
  type Concept,
  type Grade,
  type Hole,
  type Page,
  type Passage,
  type QA,
  type Question,
} from "./types";

type Screen = "home" | "run" | "book" | "read";

const KIND: Record<string, string> = {
  jargon: "умное слово без смысла",
  skipped_why: "нет «почему»",
  missing_step: "пропущен шаг",
  contradiction: "не сходится с текстом",
  vague: "туман",
  circular: "круг: сказал то же другими словами",
  incomplete: "не договорил",
};

function countWords(s: string) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

export function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [source, setSource] = useState("");
  const [stepI, setStepI] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [settings, setSettings] = useState(false);
  const [about, setAbout] = useState(false);
  const [envKey, setEnvKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState(getKey());
  const [modelDraft, setModelDraft] = useState(getModel());
  const [keyOk, setKeyOk] = useState("");

  const [tooBroad, setTooBroad] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [concept, setConcept] = useState<Concept | null>(null);
  const [explanation, setExplanation] = useState("");
  const [qa, setQa] = useState<QA[]>([]);
  const [pendingQ, setPendingQ] = useState("");
  const [answer, setAnswer] = useState("");
  const [holes, setHoles] = useState<Hole[]>([]);
  const [gapSummary, setGapSummary] = useState("");
  const [solid, setSolid] = useState(false);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [materialNotes, setMaterialNotes] = useState("");
  const [analogy, setAnalogy] = useState("");
  const [analogyFb, setAnalogyFb] = useState<{
    maps: string[];
    breaks: string[];
    question: string;
    usable: boolean;
  } | null>(null);
  const [finalText, setFinalText] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<string[]>(["", "", ""]);
  const [grade, setGrade] = useState<Grade | null>(null);
  const [book, setBook] = useState<Page[]>(getBook());
  const [reading, setReading] = useState<Page | null>(null);

  const current = STEPS[stepI];

  useEffect(() => {
    apiStatus()
      .then((s) => setEnvKey(Boolean(s.envKey)))
      .catch(() => {});
  }, []);

  function resetRun() {
    setStepI(0);
    setErr("");
    setTooBroad(false);
    setWarning(null);
    setConcepts([]);
    setConcept(null);
    setExplanation("");
    setQa([]);
    setPendingQ("");
    setAnswer("");
    setHoles([]);
    setGapSummary("");
    setSolid(false);
    setPassages([]);
    setMaterialNotes("");
    setAnalogy("");
    setAnalogyFb(null);
    setFinalText("");
    setQuestions([]);
    setAnswers(["", "", ""]);
    setGrade(null);
  }

  async function run<T>(name: string, payload: Record<string, unknown>): Promise<T> {
    setBusy(true);
    setErr("");
    try {
      return (await step(name, payload)) as T;
    } catch (e) {
      const m = e instanceof Error ? e.message : "Ошибка";
      setErr(m);
      throw e;
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    if (countWords(source) < 40) {
      setErr("Мало текста. Вставь хотя бы страницу мысли, не одно предложение.");
      return;
    }
    if (!getKey() && !envKey) {
      setSettings(true);
      setErr("Сначала ключ OpenRouter.");
      return;
    }
    resetRun();
    setScreen("run");
    try {
      const data = await run<{
        too_broad: boolean;
        warning: string | null;
        concepts: Concept[];
      }>("focus", { source });
      setTooBroad(Boolean(data.too_broad));
      setWarning(data.warning || null);
      setConcepts(data.concepts || []);
    } catch {
      setScreen("home");
    }
  }

  async function pickConcept(c: Concept) {
    setConcept(c);
    setStepI(1);
  }

  async function goYoung() {
    if (countWords(explanation) < 40) {
      setErr("Напиши объяснение своими словами. Короткий абзац — это ещё не мысль.");
      return;
    }
    try {
      const data = await run<{ question: string }>("young", {
        source,
        concept: concept?.name,
        explanation,
        qa: [],
      });
      setPendingQ(data.question);
      setStepI(2);
    } catch {
      /* stay */
    }
  }

  async function sendAnswer() {
    if (answer.trim().length < 8) return;
    const nextQa = [...qa, { q: pendingQ, a: answer.trim() }];
    setQa(nextQa);
    setAnswer("");
    try {
      const data = await run<{ question: string; ready_for_gaps?: boolean }>("young", {
        source,
        concept: concept?.name,
        explanation,
        qa: nextQa,
      });
      setPendingQ(data.question);
    } catch {
      /* keep */
    }
  }

  async function goGaps() {
    try {
      const data = await run<{ solid: boolean; summary: string; holes: Hole[] }>("gaps", {
        source,
        concept: concept?.name,
        explanation,
        qa,
      });
      setSolid(Boolean(data.solid));
      setGapSummary(data.summary || "");
      setHoles(data.holes || []);
      setStepI(3);
    } catch {
      /* stay */
    }
  }

  async function goMaterial() {
    try {
      const data = await run<{ passages: Passage[] }>("material", {
        source,
        concept: concept?.name,
        explanation,
        holes,
      });
      setPassages(data.passages || []);
      setStepI(4);
    } catch {
      /* stay */
    }
  }

  async function goAnalogy() {
    setStepI(5);
  }

  async function testAnalogy() {
    if (countWords(analogy) < 12) {
      setErr("Аналогия — это сравнение. Одно предложение минимум.");
      return;
    }
    try {
      const data = await run<{
        maps: string[];
        breaks: string[];
        question: string;
        usable: boolean;
      }>("analogy", {
        source,
        concept: concept?.name,
        explanation,
        materialNotes,
        analogy,
      });
      setAnalogyFb(data);
    } catch {
      /* keep */
    }
  }

  async function goNail() {
    setStepI(6);
  }

  async function makeQuiz() {
    if (countWords(finalText) < 30) {
      setErr("Сначала напиши чистое объяснение заново. Без книги.");
      return;
    }
    try {
      const data = await run<{ questions: Question[] }>("quiz", {
        source,
        concept: concept?.name,
        explanation,
        final: finalText,
        analogy,
        materialNotes,
      });
      setQuestions((data.questions || []).slice(0, 3));
      setAnswers(["", "", ""]);
    } catch {
      /* keep */
    }
  }

  async function gradeIt() {
    try {
      const data = await run<Grade>("grade", {
        source,
        concept: concept?.name,
        explanation,
        final: finalText,
        analogy,
        materialNotes,
        qa,
        questions,
        answers,
      });
      setGrade(data);
      const page: Page = {
        id: crypto.randomUUID(),
        at: Date.now(),
        concept: concept?.name || "",
        final: finalText,
        score: data.score,
      };
      addPage(page);
      setBook(getBook());
    } catch {
      /* keep */
    }
  }

  async function saveSettings() {
    setKey(keyDraft);
    setModel(modelDraft);
    setKeyOk("");
    setErr("");
    setBusy(true);
    try {
      await testKey(keyDraft, modelDraft);
      setKeyOk("Ключ принят.");
      setEnvKey(true);
    } catch (e) {
      setKeyOk("");
      setErr(e instanceof Error ? e.message : "Ключ не подошёл");
    } finally {
      setBusy(false);
    }
  }

  const doneLetters = useMemo(() => {
    const d = new Array(7).fill(false);
    if (concept) d[0] = true;
    if (explanation.trim() && stepI > 1) d[1] = true;
    if (qa.length >= 1 && stepI > 2) d[2] = true;
    if (holes.length + (gapSummary ? 1 : 0) > 0 && stepI > 3) d[3] = true;
    if (materialNotes.trim() && stepI > 4) d[4] = true;
    if (analogy.trim() && stepI > 5) d[5] = true;
    if (grade) d[6] = true;
    return d;
  }, [concept, explanation, qa, holes, gapSummary, materialNotes, analogy, grade, stepI]);

  return (
    <div className="room">
      <div className={`frame ${busy ? "busy" : ""}`}>
        <header className="topbar">
          <button
            className="brand"
            onClick={() => {
              setScreen("home");
            }}
          >
            <strong>FEYNMAN</strong>
            <span>не обманывай себя</span>
          </button>
          <div className="top-actions">
            <button className="ghost" onClick={() => setScreen("book")}>
              Тетрадь
            </button>
            <button className="ghost" onClick={() => setAbout(true)}>
              Зачем
            </button>
            <button className="ghost" onClick={() => setSettings(true)}>
              Ключ
            </button>
            {busy && <span className="hint" style={{ margin: 0 }}>думает…</span>}
          </div>
        </header>

        <div className="stage">
          {err && <div className="err">{err}</div>}

          {screen === "home" && (
            <div className="hero">
              <div>
                <h1 className="word">
                  FEYN<i>MAN</i>
                </h1>
                <p className="lede">Если не можешь объяснить просто — ты ещё не понял.</p>
                <p className="sub">
                  Вставь текст. Дальше ты учишь, ИИ — ученик. Он не расскажет тему за тебя.
                  Он ловит жаргон, дыры и ложь самому себе. Семь букв — семь шагов. Это не
                  чат.
                </p>
                <div className="letters-legend">
                  {STEPS.map((s, i) => (
                    <small key={i}>
                      {s.letter} {s.title}
                    </small>
                  ))}
                </div>
              </div>
              <div className="paste">
                <h2>Текст, который хочешь понять</h2>
                <p>Статья, конспект, глава. Лучше один механизм, не целая книга.</p>
                <textarea
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="Вставь сюда…"
                />
                <div className="row">
                  <button className="primary" onClick={start} disabled={busy}>
                    Начать
                  </button>
                  <button
                    className="secondary"
                    onClick={() => {
                      setSource(DEMO);
                    }}
                  >
                    Пример: сложный процент
                  </button>
                </div>
                <div className="meta">
                  <span>{countWords(source)} слов</span>
                  <span>{getKey() || envKey ? "ключ есть" : "ключа нет"}</span>
                </div>
              </div>
            </div>
          )}

          {screen === "book" && (
            <div>
              <p className="kicker">NOTEBOOK</p>
              <h1 className="station">Тетрадь вещей, которые ты понял</h1>
              <p className="hint">Сюда падают финальные объяснения. Если пусто — ещё ничего не добил до конца.</p>
              {book.length === 0 && <p className="hint">Пусто.</p>}
              <div className="book">
                {book.map((p) => (
                  <button
                    key={p.id}
                    className="page"
                    onClick={() => {
                      setReading(p);
                      setScreen("read");
                    }}
                  >
                    <b>{p.concept}</b>
                    <small>
                      {new Date(p.at).toLocaleString("ru")} · {p.score}/10
                    </small>
                    <p>{p.final}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {screen === "read" && reading && (
            <div>
              <p className="kicker">PAGE</p>
              <h1 className="station">{reading.concept}</h1>
              <p className="hint">
                {new Date(reading.at).toLocaleString("ru")} · оценка {reading.score}/10
              </p>
              <div className="paper">
                <p style={{ fontFamily: "Fraunces, serif", fontSize: 18, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
                  {reading.final}
                </p>
              </div>
              <div className="row" style={{ marginTop: 12 }}>
                <button className="ghost" onClick={() => setScreen("book")}>
                  Назад
                </button>
              </div>
            </div>
          )}

          {screen === "run" && (
            <div className={`work ${current.key === "young" || current.key === "material" ? "split" : ""}`}>
              <section>
                <p className="kicker">
                  {current.letter} — {current.hint}
                </p>
                <h1 className="station">{current.title}</h1>

                {current.key === "focus" && (
                  <>
                    <p className="hint">
                      Нельзя «пройти Фейнманом» целую главу. Выбери одну идею. Если текст широкий — это
                      предупреждение, не приговор.
                    </p>
                    {tooBroad && warning && <p className="warn">{warning}</p>}
                    <div className="concepts">
                      {busy && concepts.length === 0 && <p className="hint">Режу текст на идеи…</p>}
                      {concepts.map((c) => (
                        <button key={c.id} className="card" onClick={() => pickConcept(c)}>
                          <b>{c.name}</b>
                          <span>{c.hook}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {current.key === "explain" && (
                  <>
                    <p className="hint">
                      Текст спрятан. Объясни «{concept?.name}» так, будто рядом умный 12-летний. Что
                      это. Почему так. Без слов, которые сам не можешь открыть.
                    </p>
                    <div className="paper">
                      <textarea
                        value={explanation}
                        onChange={(e) => setExplanation(e.target.value)}
                        placeholder="Это когда… Потому что…"
                      />
                      <div className="meta">
                        <span>{countWords(explanation)} слов</span>
                        <span>не подглядывай</span>
                      </div>
                    </div>
                    <div className="row">
                      <button className="primary" onClick={goYoung} disabled={busy}>
                        Учить ученика
                      </button>
                    </div>
                  </>
                )}

                {current.key === "young" && (
                  <>
                    <p className="hint">
                      Он не знает тему. Если ты сказал «капитализация» и не объяснил — он спросит, что
                      это. Отвечай. Минимум три круга.
                    </p>
                    <div className="chat">
                      {qa.map((t, i) => (
                        <div key={i}>
                          <div className="bubble kid">— {t.q}</div>
                          <div className="bubble you">{t.a}</div>
                        </div>
                      ))}
                      {pendingQ && <div className="bubble kid">— {pendingQ}</div>}
                    </div>
                    <div className="paper" style={{ minHeight: 0, marginTop: 10 }}>
                      <textarea
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        placeholder="Ответь ученику…"
                        style={{ minHeight: 90 }}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") sendAnswer();
                        }}
                      />
                    </div>
                    <div className="row">
                      <button className="primary" onClick={sendAnswer} disabled={busy}>
                        Ответить
                      </button>
                      <button
                        className="ghost"
                        onClick={goGaps}
                        disabled={busy || qa.length < 3}
                      >
                        Хватит вопросов — ищи дыры
                      </button>
                    </div>
                    {qa.length < 3 && (
                      <p className="hint">Ещё {3 - qa.length} ответа, потом можно дальше.</p>
                    )}
                  </>
                )}

                {current.key === "gaps" && (
                  <>
                    <p className="hint">
                      Дыра — место, где ты запнулся, спрятался за словом или перескочил «почему».
                    </p>
                    {gapSummary && <p className={solid ? "okmsg" : "warn"}>{gapSummary}</p>}
                    <div className="holes">
                      {holes.map((h) => (
                        <div className="hole" key={h.id}>
                          <b>{KIND[h.kind] || h.kind}</b>
                          <q>«{h.quote}»</q>
                          <p>{h.why}</p>
                          <p>Искать в тексте: {h.look_for}</p>
                        </div>
                      ))}
                    </div>
                    <div className="row">
                      <button className="primary" onClick={goMaterial} disabled={busy}>
                        Открыть текст на дырах
                      </button>
                    </div>
                  </>
                )}

                {current.key === "material" && (
                  <>
                    <p className="hint">
                      Не перечитывай всё. Только куски, которые закрывают дыры. Потом своими словами —
                      что теперь ясно.
                    </p>
                    <div className="paper" style={{ minHeight: 180 }}>
                      <textarea
                        value={materialNotes}
                        onChange={(e) => setMaterialNotes(e.target.value)}
                        placeholder="Теперь я вижу, что…"
                      />
                    </div>
                    <div className="row">
                      <button
                        className="primary"
                        onClick={goAnalogy}
                        disabled={busy || countWords(materialNotes) < 15}
                      >
                        К аналогии
                      </button>
                    </div>
                  </>
                )}

                {current.key === "analogy" && (
                  <>
                    <p className="hint">
                      Сравни идею с чем-то из жизни. Не красиво — точно. ИИ не придумает за тебя. Он
                      скажет, где сравнение врёт.
                    </p>
                    <div className="paper" style={{ minHeight: 140 }}>
                      <textarea
                        value={analogy}
                        onChange={(e) => setAnalogy(e.target.value)}
                        placeholder="Это как…"
                        style={{ minHeight: 120 }}
                      />
                    </div>
                    <div className="row">
                      <button className="primary" onClick={testAnalogy} disabled={busy}>
                        Проверить образ
                      </button>
                      <button
                        className="ghost"
                        onClick={goNail}
                        disabled={!analogyFb}
                      >
                        Финальное объяснение
                      </button>
                    </div>
                    {analogyFb && (
                      <div className="holes" style={{ marginTop: 12 }}>
                        {analogyFb.maps?.map((m, i) => (
                          <p key={`m${i}`} className="okmsg">
                            Сходится: {m}
                          </p>
                        ))}
                        {analogyFb.breaks?.map((m, i) => (
                          <p key={`b${i}`} className="warn">
                            Ломается: {m}
                          </p>
                        ))}
                        {analogyFb.question && (
                          <p className="hint">Вопрос: {analogyFb.question}</p>
                        )}
                      </div>
                    )}
                  </>
                )}

                {current.key === "nail" && (
                  <>
                    {!questions.length && !grade && (
                      <>
                        <p className="hint">
                          Книга снова закрыта. Напиши объяснение чисто. Короче, чем в первый раз.
                          Потом три вопроса из памяти.
                        </p>
                        <div className="paper">
                          <textarea
                            value={finalText}
                            onChange={(e) => setFinalText(e.target.value)}
                            placeholder="Если совсем коротко…"
                          />
                        </div>
                        <div className="row">
                          <button className="primary" onClick={makeQuiz} disabled={busy}>
                            Проверка
                          </button>
                        </div>
                      </>
                    )}
                    {questions.length > 0 && !grade && (
                      <>
                        <p className="hint">Без текста. Пиши как есть.</p>
                        <div className="quiz">
                          {questions.map((q, i) => (
                            <div className="q" key={q.id}>
                              <label>{q.kind}</label>
                              <p>{q.prompt}</p>
                              <textarea
                                value={answers[i] || ""}
                                onChange={(e) => {
                                  const n = [...answers];
                                  n[i] = e.target.value;
                                  setAnswers(n);
                                }}
                              />
                            </div>
                          ))}
                        </div>
                        <div className="row">
                          <button
                            className="primary"
                            onClick={gradeIt}
                            disabled={busy || answers.some((a) => a.trim().length < 6)}
                          >
                            Честная оценка
                          </button>
                        </div>
                      </>
                    )}
                    {grade && (
                      <div className="grade">
                        <div className="score">{grade.score}</div>
                        <div>
                          <p className="lede" style={{ maxWidth: "none", fontSize: 20 }}>
                            {grade.verdict}
                          </p>
                          {grade.owned?.length > 0 && (
                            <>
                              <p className="okmsg">Понял</p>
                              <ul>
                                {grade.owned.map((x, i) => (
                                  <li key={i}>{x}</li>
                                ))}
                              </ul>
                            </>
                          )}
                          {grade.still_fake?.length > 0 && (
                            <>
                              <p className="warn">Ещё врёшь себе</p>
                              <ul>
                                {grade.still_fake.map((x, i) => (
                                  <li key={i}>{x}</li>
                                ))}
                              </ul>
                            </>
                          )}
                          {grade.next && <p className="hint">Дальше: {grade.next}</p>}
                          <div className="row">
                            <button className="primary" onClick={() => setScreen("home")}>
                              Новый текст
                            </button>
                            <button className="ghost" onClick={() => setScreen("book")}>
                              Тетрадь
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>

              {current.key === "young" && (
                <aside className="panel" style={{ background: "transparent", color: "var(--chalk)", boxShadow: "none", border: "1px dashed var(--rule)" }}>
                  <p className="kicker">ТВОЁ ОБЪЯСНЕНИЕ</p>
                  <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{explanation}</p>
                </aside>
              )}
              {current.key === "material" && (
                <aside>
                  <div className="passages">
                    {passages.map((p, i) => (
                      <div className="passage" key={i}>
                        <i>{p.pointer}</i>
                        <q>{p.quote}</q>
                      </div>
                    ))}
                  </div>
                </aside>
              )}
            </div>
          )}
        </div>

        <nav className="rail" aria-label="Шаги">
          {STEPS.map((s, i) => (
            <button
              key={i}
              className={`tile ${i === stepI && screen === "run" ? "on" : ""} ${doneLetters[i] ? "done" : ""}`}
              title={`${s.letter} ${s.title}`}
            >
              <b>{s.letter}</b>
              <span>{s.title}</span>
            </button>
          ))}
        </nav>
      </div>

      {settings && (
        <div className="modal-back" onClick={() => setSettings(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Ключ OpenRouter</h2>
            <p>
              Сайт ходит в OpenRouter с твоей машины. Ключ живёт в браузере. Можно также положить его
              в файл .env.
            </p>
            <label>Ключ</label>
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="sk-or-…"
            />
            <label>Модель</label>
            <select value={modelDraft} onChange={(e) => setModelDraft(e.target.value)}>
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            {keyOk && <p className="okmsg">{keyOk}</p>}
            <div className="row">
              <button className="primary" onClick={saveSettings} disabled={busy}>
                Проверить и сохранить
              </button>
              <button className="secondary" onClick={() => setSettings(false)}>
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}

      {about && (
        <div className="modal-back" onClick={() => setAbout(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Как это устроено</h2>
            <p>
              Фейнман не публиковал «семь букв». Он проверял понимание так: объясни просто, найди
              дыру, вернись к источнику, упрости. Буквы F-E-Y-N-M-A-N — это эти шаги, разложенные так,
              чтобы их нельзя было проскочить.
            </p>
            <ol>
              <li>
                <b>F фокус.</b> Одна идея. Глава — слишком широко.
              </li>
              <li>
                <b>E из памяти.</b> Пишешь без текста. Вспоминание учит лучше перечитывания.
              </li>
              <li>
                <b>Y юный ум.</b> Учишь ребёнка. Готовность учить уже улучшает запоминание.
              </li>
              <li>
                <b>N найти дыры.</b> Жаргон и пропущенное «почему» — не знание.
              </li>
              <li>
                <b>M материал.</b> Назад к тексту только за дырами. Не всё сначала.
              </li>
              <li>
                <b>A аналогия.</b> Образ, который ты сам придумал. Чужой образ не считается.
              </li>
              <li>
                <b>N намертво.</b> Снова без книги и короткая проверка. Тест — лучший способ закрепить.
              </li>
            </ol>
            <p>
              ИИ здесь не учитель. Если он объяснит за тебя, ты получишь ощущение понимания без
              понимания. Поэтому он только спрашивает, указывает дыры и оценивает честно.
            </p>
            <div className="row">
              <button className="primary" onClick={() => setAbout(false)}>
                Понятно
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
