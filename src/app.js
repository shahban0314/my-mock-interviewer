const QUESTIONS = [
  {
    topic: "Model Evaluation",
    question:
      "How do you choose the right evaluation metric for a machine learning model, especially when the dataset is imbalanced?",
    hint: "Consider precision, recall, F1 score, PR-AUC, and the real-world cost of false positives versus false negatives.",
  },
  {
    topic: "RAG & LLM Systems",
    question:
      "What is Retrieval-Augmented Generation (RAG), and when would you choose it over fine-tuning a large language model?",
    hint: "Compare knowledge freshness, traceability, cost, latency, and how each changes model behavior.",
  },
  {
    topic: "Generalization",
    question:
      "How do you diagnose overfitting in a model, and what techniques do you use to reduce it?",
    hint: "Explain what you look for in training vs. validation metrics and name practical fixes such as regularization, dropout, or better data.",
  },
  {
    topic: "Production Deployment",
    question:
      "Walk through how you would deploy an AI model to production and monitor it after launch.",
    hint: "Cover serving latency, versioning, fallback behavior, drift detection, and how you track real user quality.",
  },
  {
    topic: "Reliability & Quality",
    question:
      "How would you reduce hallucinations and evaluate output quality in an LLM-powered feature?",
    hint: "Discuss grounding, structured outputs, prompt design, automated test suites, and human review.",
  },
];

const state = {
  screen: "welcome", // "welcome" | "interview" | "summary"
  currentIndex: 0,
  answers: QUESTIONS.map(() => ""),
  copyResetTimer: null,
  recognition: null,
  isListening: false,
  speechBaseText: "",
  speakTimerId: null,
  speakStartedAt: null,
  speakElapsedMs: 0,
};

// Elements
const brandLink = document.getElementById("brand-link");
const headerRestartBtn = document.getElementById("header-restart-btn");

const welcomeScreen = document.getElementById("welcome-screen");
const interviewScreen = document.getElementById("interview-screen");
const summaryScreen = document.getElementById("summary-screen");

const topicList = document.getElementById("topic-list");
const startBtn = document.getElementById("start-btn");

const questionCounter = document.getElementById("question-counter");
const questionTopic = document.getElementById("question-topic");
const progressBarWrap = document.getElementById("progress-bar-wrap");
const progressFill = document.getElementById("progress-fill");
const stepIndicators = document.getElementById("step-indicators");

const questionText = document.getElementById("question-text");
const questionHint = document.getElementById("question-hint");
const speakBtn = document.getElementById("speak-btn");
const speakBtnLabel = document.getElementById("speak-btn-label");
const speakTimer = document.getElementById("speak-timer");
const speechMessage = document.getElementById("speech-message");
const answerInput = document.getElementById("answer-input");
const answerError = document.getElementById("answer-error");
const wordCount = document.getElementById("word-count");
const nextBtn = document.getElementById("next-btn");
const nextBtnLabel = document.getElementById("next-btn-label");

const reviewList = document.getElementById("review-list");
const totalWords = document.getElementById("total-words");
const copyBtn = document.getElementById("copy-btn");
const copyBtnLabel = document.getElementById("copy-btn-label");
const restartBtn = document.getElementById("restart-btn");
const restartBottomBtn = document.getElementById("restart-bottom-btn");

function countWords(text) {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}

function formatWordCount(count) {
  return count === 1 ? "1 word" : `${count} words`;
}

function padNumber(num) {
  return String(num).padStart(2, "0");
}

function clearValidationError() {
  answerError.hidden = true;
  answerInput.classList.remove("is-invalid");
  answerInput.removeAttribute("aria-invalid");
}

function showValidationError() {
  answerError.hidden = false;
  answerInput.classList.add("is-invalid");
  answerInput.setAttribute("aria-invalid", "true");
  answerInput.focus();
}

function updateLiveWordCount() {
  const count = countWords(answerInput.value);
  wordCount.textContent = formatWordCount(count);
}

function getSpeechRecognitionCtor() {
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function clearSpeechMessage() {
  speechMessage.hidden = true;
  speechMessage.textContent = "";
  speechMessage.classList.remove("is-error");
}

function showSpeechMessage(text, isError = false) {
  speechMessage.textContent = text;
  speechMessage.classList.toggle("is-error", isError);
  speechMessage.hidden = false;
}

function formatSpeakingTime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function renderSpeakTimer() {
  const activeMs = state.speakStartedAt ? Date.now() - state.speakStartedAt : 0;
  const totalMs = state.speakElapsedMs + activeMs;
  speakTimer.textContent = formatSpeakingTime(totalMs);
}

function startSpeakTimer() {
  if (state.speakTimerId !== null) {
    return;
  }
  state.speakStartedAt = Date.now();
  speakTimer.hidden = false;
  speakTimer.classList.add("is-active");
  renderSpeakTimer();
  state.speakTimerId = window.setInterval(renderSpeakTimer, 250);
}

function stopSpeakTimer() {
  if (state.speakStartedAt !== null) {
    state.speakElapsedMs += Date.now() - state.speakStartedAt;
    state.speakStartedAt = null;
  }
  if (state.speakTimerId !== null) {
    window.clearInterval(state.speakTimerId);
    state.speakTimerId = null;
  }
  speakTimer.classList.remove("is-active");
  if (state.speakElapsedMs > 0) {
    renderSpeakTimer();
  }
}

function resetSpeakTimer() {
  stopSpeakTimer();
  state.speakElapsedMs = 0;
  speakTimer.textContent = "00:00";
  speakTimer.hidden = true;
}

function setListeningUI(listening) {
  state.isListening = listening;
  speakBtn.setAttribute("aria-pressed", String(listening));
  speakBtn.classList.toggle("is-listening", listening);
  speakBtnLabel.textContent = listening ? "Listening..." : "Speak your answer";
  if (listening) {
    startSpeakTimer();
  } else {
    stopSpeakTimer();
  }
}

function stopSpeechRecognition(clearStatus = false) {
  if (state.recognition) {
    const active = state.recognition;
    state.recognition = null;
    try {
      active.stop();
    } catch {
      // Already stopped
    }
  }
  setListeningUI(false);
  if (clearStatus) {
    clearSpeechMessage();
  }
}

function combineSpeechText(baseText, spokenText) {
  const cleanSpoken = spokenText.trim();
  if (!cleanSpoken) {
    return baseText;
  }
  if (!baseText.trim()) {
    return cleanSpoken;
  }
  const needsSpace = !/\s$/.test(baseText);
  return `${baseText}${needsSpace ? " " : ""}${cleanSpoken}`;
}

function handleToggleSpeak() {
  if (state.isListening) {
    stopSpeechRecognition(true);
    answerInput.focus();
    return;
  }

  const SpeechRecognitionCtor = getSpeechRecognitionCtor();
  if (!SpeechRecognitionCtor) {
    showSpeechMessage(
      "Speech recognition is not supported in this browser. Please type your answer instead.",
      true
    );
    answerInput.focus();
    return;
  }

  clearSpeechMessage();
  state.speechBaseText = answerInput.value;

  let recognition;
  try {
    recognition = new SpeechRecognitionCtor();
  } catch {
    showSpeechMessage(
      "Could not start speech recognition. Please type your answer instead.",
      true
    );
    answerInput.focus();
    return;
  }

  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = document.documentElement.lang || "en-US";

  let encounteredError = false;

  recognition.onstart = () => {
    if (state.recognition === recognition) {
      setListeningUI(true);
      showSpeechMessage(
        "Listening... Speak clearly, then click the button again to stop.",
        false
      );
    }
  };

  recognition.onresult = (event) => {
    if (state.recognition !== recognition) {
      return;
    }

    let finalTranscript = "";
    let interimTranscript = "";

    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      const transcript = result[0] ? result[0].transcript : "";
      if (result.isFinal) {
        finalTranscript += transcript;
      } else {
        interimTranscript += transcript;
      }
    }

    const combined = combineSpeechText(
      state.speechBaseText,
      `${finalTranscript}${interimTranscript}`
    );
    answerInput.value = combined;
    updateLiveWordCount();

    if (combined.trim().length > 0 && !answerError.hidden) {
      clearValidationError();
    }
  };

  recognition.onerror = (event) => {
    if (state.recognition !== recognition) {
      return;
    }

    encounteredError = true;
    const errorCode = event.error;
    let message =
      "Voice input stopped unexpectedly. Please try again or type your answer instead.";

    if (errorCode === "not-allowed" || errorCode === "service-not-allowed") {
      message =
        "Microphone access is blocked. Please allow microphone permission in your browser settings, or type your answer instead.";
    } else if (errorCode === "audio-capture") {
      message =
        "No microphone was found. Please connect a microphone or type your answer instead.";
    } else if (errorCode === "no-speech") {
      message =
        "No speech was detected. Click Speak your answer to try again, or type your answer instead.";
    } else if (errorCode === "aborted") {
      return;
    }

    showSpeechMessage(message, true);
    answerInput.focus();
  };

  recognition.onend = () => {
    if (state.recognition === recognition) {
      state.recognition = null;
      setListeningUI(false);
      if (!encounteredError) {
        clearSpeechMessage();
      }
    }
  };

  state.recognition = recognition;

  try {
    recognition.start();
  } catch {
    state.recognition = null;
    setListeningUI(false);
    showSpeechMessage(
      "Microphone access could not be started. Please check browser permissions or type your answer instead.",
      true
    );
    answerInput.focus();
  }
}

function renderTopicPreview() {
  topicList.innerHTML = "";
  QUESTIONS.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "topic-item";

    const numSpan = document.createElement("span");
    numSpan.className = "topic-num";
    numSpan.textContent = `${padNumber(index + 1)}.`;

    const nameSpan = document.createElement("span");
    nameSpan.className = "topic-name";
    nameSpan.textContent = item.topic;

    li.appendChild(numSpan);
    li.appendChild(nameSpan);
    topicList.appendChild(li);
  });
}

function renderStepIndicators() {
  stepIndicators.innerHTML = "";
  QUESTIONS.forEach((_, index) => {
    const step = document.createElement("span");
    step.className = "step-item";
    if (index < state.currentIndex) {
      step.classList.add("is-done");
      step.textContent = `${padNumber(index + 1)} Done`;
    } else if (index === state.currentIndex) {
      step.classList.add("is-current");
      step.textContent = `${padNumber(index + 1)} Current`;
    } else {
      step.textContent = padNumber(index + 1);
    }
    stepIndicators.appendChild(step);
  });
}

function renderQuestion() {
  const total = QUESTIONS.length;
  const current = QUESTIONS[state.currentIndex];
  const number = state.currentIndex + 1;

  questionCounter.textContent = `Question ${number} of ${total}`;
  questionTopic.textContent = current.topic;
  questionText.textContent = current.question;
  questionHint.textContent = current.hint;

  progressBarWrap.setAttribute("aria-valuenow", String(number));
  progressFill.style.transform = `scaleX(${number / total})`;

  answerInput.value = state.answers[state.currentIndex] || "";
  stopSpeechRecognition(true);
  resetSpeakTimer();
  clearValidationError();
  updateLiveWordCount();
  renderStepIndicators();

  if (state.currentIndex === total - 1) {
    nextBtnLabel.textContent = "Finish & View Answers";
  } else {
    nextBtnLabel.textContent = "Next";
  }
}

function renderSummary() {
  reviewList.innerHTML = "";
  let grandTotalWords = 0;

  QUESTIONS.forEach((item, index) => {
    const answerText = state.answers[index];
    const words = countWords(answerText);
    grandTotalWords += words;

    const article = document.createElement("article");
    article.className = "review-item";

    const meta = document.createElement("div");
    meta.className = "review-item-meta";

    const label = document.createElement("span");
    label.className = "review-item-label";

    const num = document.createElement("span");
    num.className = "review-item-num";
    num.textContent = padNumber(index + 1);

    const sep = document.createElement("span");
    sep.className = "meta-separator";
    sep.setAttribute("aria-hidden", "true");
    sep.textContent = "·";

    const topic = document.createElement("span");
    topic.textContent = item.topic;

    label.appendChild(num);
    label.appendChild(sep);
    label.appendChild(topic);

    const wc = document.createElement("span");
    wc.className = "tabular";
    wc.textContent = formatWordCount(words);

    meta.appendChild(label);
    meta.appendChild(wc);

    const heading = document.createElement("h2");
    heading.className = "review-question";
    heading.textContent = item.question;

    const ansLabel = document.createElement("p");
    ansLabel.className = "review-answer-label";
    ansLabel.textContent = "Your answer";

    const ansBody = document.createElement("p");
    ansBody.className = "review-answer";
    ansBody.textContent = answerText;

    article.appendChild(meta);
    article.appendChild(heading);
    article.appendChild(ansLabel);
    article.appendChild(ansBody);

    reviewList.appendChild(article);
  });

  totalWords.textContent = `${grandTotalWords} ${
    grandTotalWords === 1 ? "word" : "words"
  } total`;
}

function showScreen(screenName, shouldFocus = true) {
  state.screen = screenName;

  welcomeScreen.hidden = screenName !== "welcome";
  interviewScreen.hidden = screenName !== "interview";
  summaryScreen.hidden = screenName !== "summary";

  headerRestartBtn.hidden = screenName === "welcome";

  window.scrollTo({ top: 0, behavior: "auto" });

  if (screenName === "welcome") {
    if (shouldFocus) {
      startBtn.focus();
    }
  } else if (screenName === "interview") {
    renderQuestion();
    if (shouldFocus) {
      answerInput.focus();
    }
  } else if (screenName === "summary") {
    renderSummary();
    if (shouldFocus) {
      restartBtn.focus();
    }
  }
}

function handleStart() {
  state.currentIndex = 0;
  state.answers = QUESTIONS.map(() => "");
  showScreen("interview");
}

function handleNext() {
  stopSpeechRecognition(true);
  const trimmed = answerInput.value.trim();

  if (!trimmed) {
    showValidationError();
    return;
  }

  state.answers[state.currentIndex] = answerInput.value.trim();
  clearValidationError();

  if (state.currentIndex < QUESTIONS.length - 1) {
    state.currentIndex += 1;
    renderQuestion();
    window.scrollTo({ top: 0, behavior: "auto" });
    answerInput.focus();
  } else {
    showScreen("summary");
  }
}

function handleRestart() {
  stopSpeechRecognition(true);
  resetSpeakTimer();
  if (state.copyResetTimer) {
    window.clearTimeout(state.copyResetTimer);
    state.copyResetTimer = null;
  }
  copyBtnLabel.textContent = "Copy all";
  state.currentIndex = 0;
  state.answers = QUESTIONS.map(() => "");
  answerInput.value = "";
  clearValidationError();
  updateLiveWordCount();
  reviewList.innerHTML = "";
  showScreen("welcome");
}

async function handleCopyAll() {
  const lines = QUESTIONS.map((item, index) => {
    return [
      `Question ${index + 1}: ${item.question}`,
      `Answer: ${state.answers[index]}`,
    ].join("\n");
  });

  const formatted = `My Mock Interviewer — AI Engineer\n\n${lines.join("\n\n")}`;

  try {
    await navigator.clipboard.writeText(formatted);
    copyBtnLabel.textContent = "Copied";
  } catch {
    copyBtnLabel.textContent = "Copy unavailable";
  }

  if (state.copyResetTimer) {
    window.clearTimeout(state.copyResetTimer);
  }
  state.copyResetTimer = window.setTimeout(() => {
    copyBtnLabel.textContent = "Copy all";
    state.copyResetTimer = null;
  }, 2000);
}

// Event Listeners
startBtn.addEventListener("click", handleStart);
speakBtn.addEventListener("click", handleToggleSpeak);
nextBtn.addEventListener("click", handleNext);
restartBtn.addEventListener("click", handleRestart);
restartBottomBtn.addEventListener("click", handleRestart);
headerRestartBtn.addEventListener("click", handleRestart);
copyBtn.addEventListener("click", handleCopyAll);

brandLink.addEventListener("click", (event) => {
  event.preventDefault();
  if (state.screen !== "welcome") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});

answerInput.addEventListener("input", () => {
  updateLiveWordCount();
  if (answerInput.value.trim().length > 0 && !answerError.hidden) {
    clearValidationError();
  }
});

answerInput.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    handleNext();
  }
});

// Initialize
renderTopicPreview();
showScreen("welcome", false);
