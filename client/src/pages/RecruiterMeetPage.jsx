import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SkillFlagCard from '../components/SkillFlagCard.jsx';
import SkillSelectorChips from '../components/SkillSelectorChips.jsx';
import VacancySelect from '../components/VacancySelect.jsx';
import RecruiterAvatar from '../components/RecruiterAvatar.jsx';
import { apiFetch } from '../services/api.js';

const NOTES_STORAGE_KEY = 'skyprep_interview_notes';

const EMPTY_COMPANY_PROFILE = {
  companyOverview: null,
  typicalInterviewFormat: null,
  interviewerSpecialization: null,
  openSourceInsights: null
};

const COMPANY_PROFILE_FIELDS = [
  {
    key: 'companyOverview',
    label: 'Чим займається компанія',
    multiline: true
  },
  {
    key: 'typicalInterviewFormat',
    label: 'Типовий формат співбесід',
    multiline: false
  },
  {
    key: 'interviewerSpecialization',
    label: 'Інтерв’юер (ім’я, посада / спеціалізація)',
    multiline: false
  },
  {
    key: 'openSourceInsights',
    label: 'Інсайти з відкритих джерел / відгуки',
    multiline: true
  }
];

function formatTimer(totalSec) {
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function RecruiterMeetPage({ appData, onSelectVacancy, onRefresh }) {
  const navigate = useNavigate();
  const {
    user,
    vacancies = [],
    activeVacancyId,
    userSkills = [],
    skillsCatalog = [],
    questions = []
  } = appData;

  const [selectedVacancyId, setSelectedVacancyId] = useState(
    activeVacancyId || vacancies[0]?.id || ''
  );

  // Синхронізуємо активну вакансію при переході з інших вкладок (Вакансії / Тренування / CV)
  useEffect(() => {
    if (activeVacancyId && activeVacancyId !== selectedVacancyId) {
      setSelectedVacancyId(activeVacancyId);
    }
  }, [activeVacancyId]);
  const [language, setLanguage] = useState('uk'); // 'uk' | 'en'
  const [meetState, setMeetState] = useState(null);
  const [meetSummary, setMeetSummary] = useState(null);
  const [callSeconds, setCallSeconds] = useState(0);

  // Контекст підготовки до співбесіди (компанія, інтерв'юер, Read AI / попередні нотатки, досьє й проєкти)
  const activeVacancyObj =
    vacancies.find((v) => v.id === selectedVacancyId) || vacancies[0] || null;
  const [companyName, setCompanyName] = useState(activeVacancyObj?.company || '');
  const [previousInterviewNotes, setPreviousInterviewNotes] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem(NOTES_STORAGE_KEY) || '' : ''
  );
  const [companyProfile, setCompanyProfile] = useState(EMPTY_COMPANY_PROFILE);
  const [dossier, setDossier] = useState(null);
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [isGeneratingDossier, setIsGeneratingDossier] = useState(false);
  const [isSavingFactsToVacancy, setIsSavingFactsToVacancy] = useState(false);
  const [factsSaveNotice, setFactsSaveNotice] = useState(null);
  const [dossierError, setDossierError] = useState(null);
  const [showStrategyBox, setShowStrategyBox] = useState(true);
  const [showInterviewSkillPicker, setShowInterviewSkillPicker] = useState(false);
  const [selectedSkillIds, setSelectedSkillIds] = useState(() =>
    (activeVacancyObj?.requiredSkills || []).map((rs) => rs.skillId)
  );

  // Автопідтягуємо вже розпарсене досьє, профіль компанії, проєкти та нотатки прямо з обраної вакансії!
  useEffect(() => {
    const vac = vacancies.find((v) => v.id === selectedVacancyId);
    if (!vac) return;
    setFactsSaveNotice(null);
    if (vac.company) {
      setCompanyName(vac.company);
    }
    const reqIds = (vac.requiredSkills || []).map((rs) => rs.skillId);
    if (reqIds.length > 0) {
      setSelectedSkillIds(reqIds);
    }
    const savedDossier = vac.interviewDossier;
    if (savedDossier && Object.keys(savedDossier).length > 0) {
      setDossier(savedDossier);
      setCompanyProfile({
        ...EMPTY_COMPANY_PROFILE,
        ...(savedDossier.companyProfile || {})
      });
      if (savedDossier.selectedProjectId) {
        setSelectedProjectId(savedDossier.selectedProjectId);
      } else if (savedDossier.possibleProjects?.length > 0) {
        setSelectedProjectId(savedDossier.possibleProjects[0].id);
      }
      if (vac.userNotes || savedDossier.userNotes) {
        const notesVal = vac.userNotes || savedDossier.userNotes || '';
        setPreviousInterviewNotes(notesVal);
      }
    } else {
      setDossier(null);
      setCompanyProfile(EMPTY_COMPANY_PROFILE);
      setSelectedProjectId(null);
    }
  }, [selectedVacancyId]);

  const handleSaveFactsToVacancy = async () => {
    if (!activeVacancyObj?.isCustom) return;
    setIsSavingFactsToVacancy(true);
    setFactsSaveNotice(null);
    try {
      const data = await apiFetch(`/api/vacancies/${encodeURIComponent(activeVacancyObj.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          company: companyName,
          userNotes: previousInterviewNotes,
          companyProfile,
          selectedProjectId,
          interviewDossier: {
            ...(dossier || {}),
            companyProfile,
            selectedProjectId,
            userNotes: previousInterviewNotes
          }
        })
      });
      onRefresh(data);
      setFactsSaveNotice('💾 Факти компанії, нотатки та обраний проєкт збережено у вакансію (враховуватиметься і в CV!).');
    } catch (err) {
      setFactsSaveNotice(`⚠️ Не вдалося зберегти факти: ${err.message}`);
    } finally {
      setIsSavingFactsToVacancy(false);
    }
  };

  const toggleInterviewSkill = (skillId) => {
    setSelectedSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
  };

  const handleNotesChange = (val) => {
    setPreviousInterviewNotes(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem(NOTES_STORAGE_KEY, val);
    }
  };

  const handleCompanyProfileChange = (fieldKey, rawVal) => {
    const trimmed = rawVal.trim();
    setCompanyProfile((prev) => ({
      ...prev,
      [fieldKey]: trimmed ? rawVal : null
    }));
  };

  const selectedProject =
    (dossier?.possibleProjects || []).find((p) => p.id === selectedProjectId) || null;

  const buildLocalFallbackDossier = () => {
    const vac = activeVacancyObj;
    const track = vac?.track || user?.targetRole || 'Fullstack Developer';
    const focusNames =
      selectedSkillIds.length > 0
        ? selectedSkillIds.map((id) => skillsCatalog.find((s) => s.id === id)?.name || id)
        : (vac?.requiredSkills || []).map((rs) => rs.name);

    const sampleProjects = [
      {
        id: 'local_proj_1',
        title: `Ключовий продуктовий проєкт (${track})`,
        businessGoal: `Підвищення якості та масштабування основної платформи ${companyName || vac?.company || 'компанії'}.`,
        stackOrData: focusNames.slice(0, 4).join(', ') || track,
        mainChallenge: 'Баланс між точністю/швидкодією рішення, якістю даних і бізнес-метриками.'
      },
      {
        id: 'local_proj_2',
        title: `Оптимізація та автоматизація процесів (${track})`,
        businessGoal: 'Зменшення затримок та ручної роботи команди завдяки надійній інженерній архітектурі.',
        stackOrData: focusNames.slice(0, 3).join(', ') || track,
        mainChallenge: 'Проєктування відмовостійкої системи, тестування граничних кейсів (edge cases).'
      },
      {
        id: 'local_proj_3',
        title: `Аналітичний / R&D напрям команди`,
        businessGoal: 'Перевірка нових гіпотез і швидка доставка вимірюваної цінності для бізнесу.',
        stackOrData: focusNames.join(', ') || track,
        mainChallenge: 'Обґрунтування технічних компромісів перед стейкхолдерами.'
      }
    ];

    return {
      companyName,
      engine: 'client-fallback-na',
      companyProfile: {
        companyOverview: null,
        typicalInterviewFormat: previousInterviewNotes ? 'Зазначено у ваших нотатках вище' : null,
        interviewerSpecialization: companyProfile.interviewerSpecialization || null,
        openSourceInsights: null
      },
      possibleProjects: sampleProjects,
      priorityTopics: focusNames.slice(0, 5),
      pitchOptions: [
        `Розкажіть про 1–2 найсильніших проєкти у стеку ${focusNames.slice(0, 3).join(', ') || track} за формулою «Контекст → Рішення → Вимірюваний результат».`,
        `Пов’яжіть свій досвід напряму із задачами позиції «${vac?.title || track}» та поясніть, як швидко вийдете на продуктивність.`
      ],
      trapQuestions: [
        `Який найбільш неочевидний edge case траплявся у роботі з ${focusNames[0] || track} і як ви його діагностували?`,
        previousInterviewNotes
          ? 'Готуйтеся до поглиблених питань саме по акцентах із ваших нотаток попереднього етапу.'
          : 'Як ви вимірюєте бізнес-ефект свого технічного рішення у продакшені?'
      ]
    };
  };

  const handleGenerateDossier = async () => {
    setIsGeneratingDossier(true);
    setDossierError(null);
    try {
      const data = await apiFetch('/api/meet/dossier', {
        method: 'POST',
        body: JSON.stringify({
          vacancyId: selectedVacancyId,
          companyName,
          interviewerInfo: companyProfile.interviewerSpecialization || '',
          previousInterviewNotes,
          selectedSkillIds: selectedSkillIds.length > 0 ? selectedSkillIds : null
        })
      });
      const d = data.dossier;
      setDossier({ ...d, engine: data.engine });
      setCompanyProfile({
        ...EMPTY_COMPANY_PROFILE,
        ...(d?.companyProfile || {})
      });
      if (d?.possibleProjects?.length > 0) {
        setSelectedProjectId(d.possibleProjects[0].id);
      }
    } catch (err) {
      if (err.status === 404 || !err.status) {
        const localDossier = buildLocalFallbackDossier();
        setDossier(localDossier);
        setCompanyProfile({
          ...EMPTY_COMPANY_PROFILE,
          ...localDossier.companyProfile
        });
        setSelectedProjectId(localDossier.possibleProjects[0].id);
        setDossierError(
          'Бекенд ще оновлюється після деплою — показано локальний шаблон досьє з N/A (повне Gemini-автозаповнення запрацює одразу після завершення деплою Render).'
        );
      } else {
        setDossierError(err.message || 'Не вдалося згенерувати досьє компанії.');
      }
    } finally {
      setIsGeneratingDossier(false);
    }
  };

  // Динамічні емоції геометричного рекрутера
  // frownLevel: 0 (нейтральні брови) -> 1 (сильно скошені насуплені брови через промахи)
  // waitSeconds: час очікування відповіді -> після 12 сек вмикається усмішка морального тиску
  const [frownLevel, setFrownLevel] = useState(0);
  const [waitSeconds, setWaitSeconds] = useState(0);

  // Пошарений екран для кодингу (як у Google Meet Screen Share)
  const [manualScreenShare, setManualScreenShare] = useState(false);
  const [sharedCode, setSharedCode] = useState('');

  // Стан STT / TTS / камери
  const [isRecording, setIsRecording] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [micError, setMicError] = useState(null);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [showHintBox, setShowHintBox] = useState(false);

  const videoRef = useRef(null);
  const camStreamRef = useRef(null);
  const micStreamRef = useRef(null);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const transcriptRef = useRef('');
  const utteranceRef = useRef(null);
  const speakTimerRef = useRef(null);
  const speechFallbackTimerRef = useRef(null);
  const ttsMutedRef = useRef(false);
  const voicesRef = useRef([]);

  // Попереднє завантаження голосів браузера (macOS Chrome/Safari віддають їх асинхронно)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) {
        voicesRef.current = list;
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  const isCallActive = Boolean(meetState && !meetSummary);
  const isCodingStep = meetState?.activeStep?.type === 'coding';
  const showSharedScreen = isCodingStep || manualScreenShare;

  // Загальний таймер дзвінка
  useEffect(() => {
    if (!isCallActive) return;
    const id = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isCallActive]);

  // Таймер очікування відповіді (запускає усмішку морального тиску, якщо довго мовчиш / думаєш)
  useEffect(() => {
    if (!isCallActive || isSpeaking || isSending) return;
    const id = setInterval(() => setWaitSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isCallActive, isSpeaking, isSending]);

  // Підставляємо starterCode при переході на практичне кодинг-завдання
  useEffect(() => {
    if (meetState?.activeStep?.type === 'coding') {
      setSharedCode(meetState.activeStep.starterCode || '// Напишіть рішення тут\n');
    }
  }, [meetState?.activeStep?.questionId]);

  // Прив'язка потоку вебкамери до <video>
  useEffect(() => {
    if (cameraOn && videoRef.current && camStreamRef.current) {
      videoRef.current.srcObject = camStreamRef.current;
    }
  }, [cameraOn, isCallActive, showSharedScreen]);

  // Очищення ресурсів при виході зі сторінки
  useEffect(() => {
    return () => {
      stopSpeechSynthesis();
      stopCameraStream();
      stopMicHardware();
    };
  }, []);

  // Синхронізуємо mute-стан для асинхронних колбеків TTS
  useEffect(() => {
    ttsMutedRef.current = ttsMuted;
  }, [ttsMuted]);

  // ========================== TTS (Озвучка рекрутера) ==========================
  const stopSpeechSynthesis = () => {
    if (speakTimerRef.current) {
      clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (speechFallbackTimerRef.current) {
      clearTimeout(speechFallbackTimerRef.current);
      speechFallbackTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    utteranceRef.current = null;
    setIsSpeaking(false);
  };

  // М'яке пробудження speechSynthesis без порожньої репліки ' ' (яка вішає macOS Chrome)
  const unlockSpeechSynthesis = () => {
    if (ttsMutedRef.current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.resume();
    } catch {
      // ignore
    }
  };

  const speakRecruiterText = (text, langCode = language) => {
    if (
      ttsMutedRef.current ||
      !text ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }
    try {
      const synth = window.speechSynthesis;
      stopSpeechSynthesis();

      const cleanText = String(text).replace(/[*_`#]/g, '').trim();
      if (!cleanText) return;

      // Розбиваємо довгий текст на короткі речення (macOS Chrome часто зависає на репліках > 180 символів)
      const chunks =
        cleanText.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((c) => c.trim()).filter(Boolean) || [
          cleanText
        ];

      const isEn = langCode === 'en';
      const availableVoices =
        synth.getVoices().length > 0 ? synth.getVoices() : voicesRef.current;

      const matchedVoice = isEn
        ? availableVoices.find((v) => v.lang.toLowerCase().startsWith('en'))
        : availableVoices.find(
            (v) =>
              v.lang.toLowerCase().startsWith('uk') ||
              v.name.toLowerCase().includes('lesya') ||
              v.name.toLowerCase().includes('ukrain')
          );

      const speakChunkAt = (index) => {
        if (ttsMutedRef.current || index >= chunks.length) {
          utteranceRef.current = null;
          setIsSpeaking(false);
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.lang = isEn ? 'en-US' : 'uk-UA';
        utterance.rate = 1.0;
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }

        let started = false;
        utterance.onstart = () => {
          started = true;
          if (speechFallbackTimerRef.current) {
            clearTimeout(speechFallbackTimerRef.current);
            speechFallbackTimerRef.current = null;
          }
          setIsSpeaking(true);
        };

        utterance.onend = () => {
          if (index + 1 < chunks.length && !ttsMutedRef.current) {
            speakChunkAt(index + 1);
          } else {
            utteranceRef.current = null;
            setIsSpeaking(false);
          }
        };

        utterance.onerror = () => {
          utteranceRef.current = null;
          setIsSpeaking(false);
        };

        utteranceRef.current = utterance;
        synth.resume();
        synth.speak(utterance);

        // Якщо браузер заблокував автоплей звуку й onstart не спрацював за 500мс — анімуємо рот візуально
        if (index === 0) {
          speechFallbackTimerRef.current = setTimeout(() => {
            if (!started && !ttsMutedRef.current) {
              setIsSpeaking(true);
              speechFallbackTimerRef.current = setTimeout(() => {
                setIsSpeaking(false);
              }, Math.min(4500, Math.max(1800, cleanText.length * 22)));
            }
          }, 500);
        }
      };

      speakTimerRef.current = setTimeout(() => {
        speakChunkAt(0);
      }, 90);
    } catch {
      setIsSpeaking(false);
    }
  };

  // ========================== Вебкамера (опціональна) ==========================
  const stopCameraStream = () => {
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  };

  const toggleCamera = async () => {
    setCameraError(null);
    if (cameraOn) {
      stopCameraStream();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Ваш браузер не підтримує доступ до камери.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      camStreamRef.current = stream;
      setCameraOn(true);
    } catch {
      setCameraError('Немає доступу до вебкамери (можна продовжувати лише голосом).');
    }
  };

  // ========================== STT + Запис аудіо ==========================
  const stopMicHardware = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  };

  const startVoiceRecording = async () => {
    setMicError(null);
    stopSpeechSynthesis();
    audioChunksRef.current = [];
    transcriptRef.current = liveTranscript;

    const SpeechRecognitionAPI =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (SpeechRecognitionAPI) {
      try {
        const recognition = new SpeechRecognitionAPI();
        recognition.lang = language === 'en' ? 'en-US' : 'uk-UA';
        recognition.continuous = true;
        recognition.interimResults = true;

        let finalPart = liveTranscript ? `${liveTranscript.trim()} ` : '';
        recognition.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const phrase = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalPart += `${phrase} `;
            } else {
              interim += phrase;
            }
          }
          const combined = (finalPart + interim).trim();
          transcriptRef.current = combined;
          setLiveTranscript(combined);
        };
        recognition.onerror = () => {};
        recognition.start();
        recognitionRef.current = recognition;
      } catch {
        // fallback на MediaRecorder
      }
    }

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
        setIsRecording(true);
      } catch {
        if (!recognitionRef.current) {
          setMicError('Не вдалося отримати доступ до мікрофона — введіть відповідь текстом або у вікні коду.');
        } else {
          setIsRecording(true);
        }
      }
    } else if (recognitionRef.current) {
      setIsRecording(true);
    } else {
      setMicError('Мікрофон недоступний у цьому браузері — скористайтеся текстовим полем відповіді.');
    }
  };

  const stopRecordingAndSend = async () => {
    unlockSpeechSynthesis();
    setIsRecording(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      const audioBlob = await new Promise((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || 'audio/webm'
          });
          resolve(blob);
        };
        recorder.stop();
      });
      mediaRecorderRef.current = null;
      stopMicHardware();

      let audioBase64 = null;
      let audioMimeType = audioBlob.type || 'audio/webm';
      if (audioBlob.size > 500 && audioBlob.size < 4 * 1024 * 1024) {
        audioBase64 = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const dataUrl = String(reader.result || '');
            resolve(dataUrl.includes(',') ? dataUrl.split(',')[1] : null);
          };
          reader.readAsDataURL(audioBlob);
        });
      }

      await sendCandidateAnswer({
        transcript: transcriptRef.current || liveTranscript,
        codeAnswer: showSharedScreen ? sharedCode : '',
        audioBase64,
        audioMimeType: audioMimeType.split(';')[0]
      });
    } else {
      stopMicHardware();
      const textToSend = (transcriptRef.current || liveTranscript).trim();
      if (textToSend || (showSharedScreen && sharedCode.trim())) {
        await sendCandidateAnswer({
          transcript: textToSend,
          codeAnswer: showSharedScreen ? sharedCode : ''
        });
      }
    }
  };

  // ========================== Резервний клієнтський движок міту (якщо Render ще оновлює /api/meet) ==========================
  const buildLocalMeetSession = () => {
    const isEn = language === 'en';
    const vac =
      vacancies.find((v) => v.id === selectedVacancyId) ||
      vacancies.find((v) => v.track === user?.targetRole) ||
      vacancies[0];
    const reqIds =
      selectedSkillIds.length > 0
        ? selectedSkillIds
        : (vac?.requiredSkills || []).map((s) => s.skillId);
    const vacQ = questions.filter((q) => reqIds.includes(q.skillId));
    const theoryPool = vacQ.filter((q) => q.type === 'theory');
    const codingPool = vacQ.filter((q) => q.type === 'coding');
    const fallbackCoding = questions.filter((q) => q.type === 'coding');
    const testPool = vacQ.filter((q) => q.type === 'test' || q.type === 'english_test');

    const ordered = [
      ...theoryPool.slice(0, 1),
      ...(codingPool.length > 0 ? codingPool.slice(0, 1) : fallbackCoding.slice(0, 1)),
      ...theoryPool.slice(1),
      ...codingPool.slice(1),
      ...testPool
    ];

    const seen = new Set();
    const plan = [];
    for (const q of ordered) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        plan.push({
          questionId: q.id,
          type: q.type || 'theory',
          skillId: q.skillId,
          skillName: skillsCatalog.find((s) => s.id === q.skillId)?.name || q.skillId,
          title: q.title,
          prompt: q.prompt,
          hint: q.hint,
          subtopic: q.subtopic,
          starterCode: q.starterCode || '',
          expectedConcepts: q.expectedConcepts || [],
          referenceSolution: q.referenceSolution || ''
        });
      }
      if (plan.length >= 4) break;
    }

    const first = plan[0] || {
      questionId: 'local_1',
      type: 'coding',
      skillId: 'nodejs_backend',
      skillName: 'Technical Interview',
      title: 'Практичне завдання',
      prompt: 'Опишіть та реалізуйте рішення задачі у спільному вікні.',
      hint: 'Розбийте задачу на кроки та поясніть складність алгоритму.',
      subtopic: 'Загальна інженерія',
      starterCode: 'function solve(input) {\n  // Ваш код тут\n}\n',
      expectedConcepts: ['Алгоритм', 'Складність'],
      referenceSolution: ''
    };

    const firstName = (user?.name || 'Кандидате').split(' ')[0];
    const recruiterName = companyProfile.interviewerSpecialization
      ? isEn
        ? `Elena (${companyProfile.interviewerSpecialization})`
        : `Олена (${companyProfile.interviewerSpecialization})`
      : isEn
      ? 'Elena (Tech Interviewer)'
      : 'Олена (Технічний інтерв’юер)';
    const roleTitle = vac?.title || user?.targetRole || 'Software Engineer';
    const effectiveCompanyName = companyName || vac?.company || 'SkyPrep Tech';
    const projPart = selectedProject
      ? isEn
        ? ` We are hiring specifically for our "${selectedProject.title}" project.`
        : ` Ми підбираємо спеціаліста саме на проєкт «${selectedProject.title}».`
      : '';
    const greetingText = isEn
      ? `Hi ${firstName}! I'm ${recruiterName} at ${effectiveCompanyName}. Let's conduct a technical interview for the ${roleTitle} role.${projPart} Starting with ${first.skillName}: ${first.prompt}`
      : `Привіт, ${firstName}! Я ${recruiterName} компанії ${effectiveCompanyName}. Проведемо технічну співбесіду на позицію «${roleTitle}».${projPart} Почнемо зі скіла «${first.skillName}»: ${first.prompt}`;

    return {
      sessionId: `local_meet_${Date.now()}`,
      isLocalFallback: true,
      recruiterName,
      vacancyId: vac?.id || null,
      vacancyTitle: roleTitle,
      company: effectiveCompanyName,
      selectedProject,
      language: isEn ? 'en' : 'uk',
      plan,
      evaluations: [],
      totalSteps: plan.length,
      currentStepIndex: 0,
      activeStep: first,
      messages: [
        {
          id: `msg_${Date.now()}`,
          role: 'recruiter',
          text: greetingText,
          skillId: first.skillId,
          skillName: first.skillName,
          timestamp: new Date().toISOString()
        }
      ]
    };
  };

  // ========================== API-взаємодія міту ==========================
  const handleStartCall = async () => {
    unlockSpeechSynthesis();
    setMicError(null);
    setMeetSummary(null);
    setCallSeconds(0);
    setWaitSeconds(0);
    setFrownLevel(0);
    setManualScreenShare(false);
    setUsedHint(false);
    setShowHintBox(false);
    setLiveTranscript('');
    transcriptRef.current = '';
    setIsSending(true);

    try {
      const data = await apiFetch('/api/meet/start', {
        method: 'POST',
        body: JSON.stringify({
          vacancyId: selectedVacancyId,
          language,
          selectedProject,
          selectedSkillIds: selectedSkillIds.length > 0 ? selectedSkillIds : null,
          interviewContext: {
            companyName,
            ...companyProfile,
            previousInterviewNotes
          }
        })
      });
      setMeetState(data);
      if (data.activeStep?.type === 'coding') {
        setSharedCode(data.activeStep.starterCode || '');
      }
      const firstMsg = data.messages?.[0]?.text;
      if (firstMsg) {
        speakRecruiterText(firstMsg, data.language);
      }
    } catch (err) {
      // Якщо на Render ще не оновилися нові маршрути /api/meet/* (404) — відкриваємо міт локально без блокування!
      if (err.status === 404 || !err.status) {
        const localData = buildLocalMeetSession();
        setMeetState(localData);
        if (localData.activeStep?.type === 'coding') {
          setSharedCode(localData.activeStep.starterCode || '');
        }
        const firstMsg = localData.messages?.[0]?.text;
        if (firstMsg) {
          speakRecruiterText(firstMsg, localData.language);
        }
      } else {
        setMicError(err.message);
      }
    } finally {
      setIsSending(false);
    }
  };

  const sendCandidateAnswer = async ({
    transcript = liveTranscript,
    codeAnswer = showSharedScreen ? sharedCode : '',
    audioBase64 = null,
    audioMimeType = 'audio/webm'
  }) => {
    if (!meetState?.sessionId) return;
    if (!audioBase64 && !String(transcript || '').trim() && !String(codeAnswer || '').trim()) {
      setMicError('Скажіть відповідь, введіть пояснення або напишіть код у спільному вікні.');
      return;
    }

    unlockSpeechSynthesis();
    setIsSending(true);
    setMicError(null);

    // Якщо міт працює в локальному fallback-режимі (доки Render оновлює /api/meet/*)
    if (meetState.isLocalFallback) {
      try {
        const currentStep = meetState.activeStep;
        const combined = [String(transcript || '').trim(), String(codeAnswer || '').trim()]
          .filter(Boolean)
          .join('\n\n');
        const lower = combined.toLowerCase();
        const concepts = currentStep?.expectedConcepts || [];
        const mentioned = concepts.filter((c) =>
          c
            .toLowerCase()
            .split(/[\s/(),]+/)
            .filter((w) => w.length > 2)
            .some((w) => lower.includes(w))
        );
        const missed = concepts.filter((c) => !mentioned.includes(c));
        const ratio =
          concepts.length > 0
            ? Math.min(1, Number(((mentioned.length / concepts.length) * 0.85 + (combined.length > 60 ? 0.15 : 0)).toFixed(2)))
            : combined.length > 30
            ? 0.8
            : 0.4;
        const commScore = Math.min(95, Math.max(55, Math.round(60 + combined.split(/\s+/).length * 1.3)));

        // Пробуємо синхронізувати оцінку скіла через вже існуючий /api/interview/answer
        let flagMove = { previousMastery: 55, newMastery: Math.min(100, Math.round(55 + (ratio >= 0.6 ? 12 : -7))), deltaMastery: ratio >= 0.6 ? 12 : -7 };
        if (currentStep?.questionId && !String(currentStep.questionId).startsWith('local_')) {
          try {
            const syncRes = await apiFetch('/api/interview/answer', {
              method: 'POST',
              body: JSON.stringify({
                questionId: currentStep.questionId,
                textAnswer: combined,
                selectedOption: 1,
                usedHint,
                mode: 'full_interview',
                vacancyId: meetState.vacancyId
              })
            });
            onRefresh(syncRes);
            if (syncRes?.lastAnswerOutcome?.flagMove) {
              flagMove = syncRes.lastAnswerOutcome.flagMove;
            }
          } catch {
            // залишаємо локальний розрахунок флажка
          }
        }

        const nextIdx = (meetState.currentStepIndex || 0) + 1;
        const nextStep = meetState.plan?.[nextIdx] || null;
        const isEn = meetState.language === 'en';
        let recruiterReply = '';
        if (nextStep) {
          recruiterReply =
            nextStep.type === 'coding'
              ? isEn
                ? `Thanks! Now I'm sharing a live coding window for ${nextStep.skillName}. Write your code there: ${nextStep.prompt}`
                : `Дякую! Зараз я поширю вікно редактора коду для задачі зі скіла «${nextStep.skillName}». Пишіть рішення прямо у спільному вікні: ${nextStep.prompt}`
              : isEn
              ? `Got it! Let's move on to ${nextStep.skillName}: ${nextStep.prompt}`
              : `Зрозуміло! Переходимо до скіла «${nextStep.skillName}»: ${nextStep.prompt}`;
        } else {
          recruiterReply = isEn
            ? 'Thank you! We covered all topics. Click "Finish" to see your interview summary.'
            : 'Дякую за розмову! Ми пройшли всі теми. Натисни «Завершити», щоб переглянути підсумковий фідбек.';
        }

        const displayText =
          String(transcript || '').trim() ||
          (codeAnswer ? '[Надіслано код у спільному вікні]' : '(Відповідь)');

        const nextEval = {
          stepNumber: (meetState.evaluations?.length || 0) + 1,
          questionType: currentStep.type || 'theory',
          questionTitle: currentStep.title,
          questionPrompt: currentStep.prompt,
          skillName: currentStep.skillName,
          subtopic: currentStep.subtopic,
          candidateAnswer: displayText,
          candidateCode: String(codeAnswer || '').trim() || null,
          scoreRatio: ratio,
          scorePercent: Math.round(ratio * 100),
          communicationScore: commScore,
          mentionedConcepts: mentioned,
          missedConcepts: missed,
          feedback:
            ratio >= 0.7
              ? 'Гарна відповідь! Ключові концепти розкрито.'
              : `Варто звернути увагу на: ${missed.join(', ') || currentStep.subtopic}.`,
          referenceSolution:
            currentStep.referenceSolution ||
            `Сильна відповідь має структуровано розкрити: ${(currentStep.expectedConcepts || []).join(', ') || currentStep.subtopic}.`
        };

        setFrownLevel((prev) => {
          if (ratio >= 0.78 && missed.length <= 1) return Math.max(0, Number((prev - 0.34).toFixed(2)));
          if (ratio >= 0.6) return Math.max(0, Math.min(1, Number((prev + 0.08 * missed.length - 0.12).toFixed(2))));
          return Math.min(1, Number((prev + 0.28 + Math.min(0.24, missed.length * 0.08)).toFixed(2)));
        });

        setMeetState((prev) => ({
          ...prev,
          currentStepIndex: nextStep ? nextIdx : prev.currentStepIndex,
          activeStep: nextStep || prev.activeStep,
          evaluations: [...(prev.evaluations || []), nextEval],
          messages: [
            ...(prev.messages || []),
            { id: `msg_u_${Date.now()}`, role: 'candidate', text: displayText, timestamp: new Date().toISOString() },
            {
              id: `msg_r_${Date.now() + 1}`,
              role: 'recruiter',
              text: recruiterReply,
              skillId: (nextStep || currentStep).skillId,
              skillName: (nextStep || currentStep).skillName,
              timestamp: new Date().toISOString()
            }
          ],
          lastTurn: {
            candidateTranscript: displayText,
            recruiterReply,
            scoreRatio: ratio,
            communicationScore: commScore,
            mentionedConcepts: mentioned,
            missedConcepts: missed,
            feedback:
              ratio >= 0.7
                ? 'Гарна відповідь! Ключові концепти розкрито.'
                : `Варто звернути увагу на: ${missed.join(', ') || currentStep.subtopic}.`,
            evaluatedSkillId: currentStep.skillId,
            evaluatedSkillName: currentStep.skillName,
            flagMove
          }
        }));

        setLiveTranscript('');
        transcriptRef.current = '';
        setUsedHint(false);
        setShowHintBox(false);
        setWaitSeconds(0);
        speakRecruiterText(recruiterReply, meetState.language);
      } finally {
        setIsSending(false);
      }
      return;
    }

    try {
      const data = await apiFetch('/api/meet/turn', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: meetState.sessionId,
          transcript: String(transcript || '').trim(),
          codeAnswer: String(codeAnswer || '').trim(),
          audioBase64,
          audioMimeType,
          usedHint
        })
      });
      onRefresh(data);
      setMeetState(data.meetState);
      setLiveTranscript('');
      transcriptRef.current = '';
      setUsedHint(false);
      setShowHintBox(false);
      setWaitSeconds(0); // Скидаємо таймер морального тиску після відповіді

      // Оновлюємо насупленість брів рекрутера залежно від точності та промахів:
      // Чим більше промахів — тим сильніше брови скошені; чим кращі відповіді — тим нейтральніші (0)
      const turn = data.meetState?.lastTurn;
      if (turn) {
        const score = Number(turn.scoreRatio ?? 0.5);
        const missedCount = (turn.missedConcepts || []).length;
        setFrownLevel((prev) => {
          if (score >= 0.78 && missedCount <= 1) {
            return Math.max(0, Number((prev - 0.34).toFixed(2)));
          }
          if (score >= 0.6) {
            return Math.max(0, Math.min(1, Number((prev + 0.08 * missedCount - 0.12).toFixed(2))));
          }
          const penalty = 0.28 + Math.min(0.24, missedCount * 0.08);
          return Math.min(1, Number((prev + penalty).toFixed(2)));
        });
      }

      const replyText = data.meetState?.lastTurn?.recruiterReply;
      if (replyText) {
        speakRecruiterText(replyText, data.meetState.language);
      }
    } catch (err) {
      setMicError(err.message);
    } finally {
      setIsSending(false);
    }
  };

  const handleFinishCall = async () => {
    stopSpeechSynthesis();
    stopMicHardware();
    stopCameraStream();
    setIsRecording(false);

    if (!meetState?.sessionId) return;

    if (meetState.isLocalFallback) {
      const evals = meetState.evaluations || [];
      const technicalAccuracy =
        evals.length > 0
          ? Math.round(evals.reduce((a, e) => a + e.scoreRatio * 100, 0) / evals.length)
          : 0;
      const communicationScore =
        evals.length > 0
          ? Math.round(evals.reduce((a, e) => a + e.communicationScore, 0) / evals.length)
          : 0;
      const overallScore = Math.round(technicalAccuracy * 0.65 + communicationScore * 0.35);
      setMeetSummary({
        sessionId: meetState.sessionId,
        vacancyTitle: meetState.vacancyTitle,
        company: meetState.company,
        selectedProject: meetState.selectedProject || null,
        language: meetState.language,
        turnsCount: evals.length,
        technicalAccuracy,
        communicationScore,
        overallScore,
        strengths: evals.flatMap((e) => (e.mentionedConcepts || []).map((c) => `${e.skillName}: ${c}`)).slice(0, 6),
        roadmapAdditions: evals.flatMap((e) => (e.missedConcepts || []).map((c) => `${e.skillName}: ${c}`)).slice(0, 6),
        questionReviews: evals,
        verdict:
          overallScore >= 75
            ? `Сильний виступ (${overallScore}%)! Ви впевнено пояснюєте рішення та працюєте в пошареному вікні коду.`
            : `Хороше тренування (${overallScore}%). Опрацюйте пропущені концепти у Roadmap для ще кращого результату.`
      });
      return;
    }

    setIsSending(true);
    try {
      const data = await apiFetch('/api/meet/finish', {
        method: 'POST',
        body: JSON.stringify({ sessionId: meetState.sessionId })
      });
      onRefresh(data);
      setMeetSummary(data.meetSummary);
    } catch (err) {
      setMicError(err.message);
    } finally {
      setIsSending(false);
    }
  };

  const latestRecruiterMessage =
    [...(meetState?.messages || [])].reverse().find((m) => m.role === 'recruiter') || null;

  const activeSkillId =
    meetState?.activeStep?.skillId || meetState?.lastTurn?.evaluatedSkillId || null;

  const activeSkillObj =
    userSkills.find((us) => us.skillId === activeSkillId) ||
    (activeSkillId
      ? {
          skillId: activeSkillId,
          skillName:
            skillsCatalog.find((s) => s.id === activeSkillId)?.name ||
            meetState?.activeStep?.skillName ||
            activeSkillId,
          category: skillsCatalog.find((s) => s.id === activeSkillId)?.category || 'Tech',
          effectiveMasteryScore: 45,
          approvalThreshold: 75,
          effectiveStatus: 'claimed',
          passedTest: false,
          passedTheory: false,
          passedCoding: false,
          knowledgeGaps: []
        }
      : null);

  const initials = (user?.name || 'К')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  // Статус емоції рекрутера на плитці
  const recruiterMoodLabel = isSpeaking
    ? '🔊 Говорить...'
    : isSending
    ? '🤔 Аналізує відповідь...'
    : waitSeconds >= 14
    ? `😏 Очікує відповідь (${waitSeconds}с)...`
    : frownLevel >= 0.55
    ? '🤨 Супиться (є прогалини)'
    : '🎧 Уважно слухає';

  const recruiterTile = (
    <div
      className={`meet-video-tile recruiter-tile ${isSpeaking ? 'speaking' : ''} ${
        showSharedScreen ? 'compact-tile' : ''
      }`}
    >
      <div className="meet-tile-badge">{recruiterMoodLabel}</div>

      <RecruiterAvatar
        frownLevel={frownLevel}
        waitSeconds={waitSeconds}
        isSpeaking={isSpeaking}
        compact={showSharedScreen}
      />

      <div className={`meet-sound-wave ${isSpeaking ? 'active' : ''}`} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>

      <div className="meet-tile-footer">
        <span className="meet-participant-name">{meetState?.recruiterName}</span>
        {latestRecruiterMessage && (
          <button
            type="button"
            className="meet-mini-btn"
            onClick={() => speakRecruiterText(latestRecruiterMessage.text, meetState.language)}
            title="Повторити питання голосом"
          >
            🔁
          </button>
        )}
      </div>
    </div>
  );

  const candidateTile = (
    <div
      className={`meet-video-tile candidate-tile ${isRecording ? 'recording' : ''} ${
        showSharedScreen ? 'compact-tile' : ''
      }`}
    >
      <div className="meet-tile-badge">
        {isRecording ? '🔴 Говориш (STT)...' : cameraOn ? '📷 Камера' : '🎙️ Ти'}
      </div>

      {cameraOn ? (
        <video ref={videoRef} autoPlay playsInline muted className="meet-live-video" />
      ) : (
        <>
          <div className={`meet-avatar-circle candidate ${showSharedScreen ? 'small' : ''}`}>
            {initials}
          </div>
          <div className={`meet-sound-wave candidate-wave ${isRecording ? 'active' : ''}`} aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </>
      )}

      <div className="meet-tile-footer">
        <span className="meet-participant-name">{user?.name} (Ви)</span>
        <span style={{ fontSize: '0.72rem', opacity: 0.85 }}>
          {isRecording ? 'Мікрофон ON' : 'Пауза'}
        </span>
      </div>
    </div>
  );

  return (
    <div style={{ width: '100%', maxWidth: '100%' }}>
      {/* Шапка сторінки «Співбесіда» */}
      <div className="glass-card" style={{ marginBottom: '18px' }}>
        <div className="page-header-row">
          <div style={{ minWidth: 0, flex: '1 1 260px' }}>
            <span className="skill-category-tag">🎥 Імітована голосова співбесіда • Google Meet + Live Coding</span>
            <h1 style={{ margin: '4px 0 6px', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
              Співбесіда з технічним інтерв’юером
            </h1>
            <p style={{ margin: 0, color: 'var(--slate-700)', fontSize: '0.9rem' }}>
              Додайте контекст компанії чи нотатки з Read AI, оберіть можливий проєкт команди — і пройдіть живу співбесіду з простим лайв-кодингом у спільному вікні.
            </p>
          </div>

          {!isCallActive && (
            <div className="inline-action-row" style={{ gap: '10px' }}>
              <VacancySelect
                vacancies={vacancies}
                value={selectedVacancyId}
                onChange={(vacId) => {
                  setSelectedVacancyId(vacId);
                  if (onSelectVacancy) onSelectVacancy(vacId);
                }}
              />

              <div className="inline-action-row" style={{ gap: '6px' }}>
                <button
                  type="button"
                  className={language === 'uk' ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '8px 12px' }}
                  onClick={() => setLanguage('uk')}
                >
                  🇺🇦 Укр
                </button>
                <button
                  type="button"
                  className={language === 'en' ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '8px 12px' }}
                  onClick={() => setLanguage('en')}
                >
                  🇬🇧 English
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* СТАН 1: ЛОБІ ПЕРЕД СПІВБЕСІДОЮ (Контекст компанії, Read AI, автозаповнення Gemini з N/A, вибір проєкту) */}
      {!meetState && !meetSummary && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Блок 1: Вхідні дані контексту + Read AI + кнопка автозаповнення Gemini */}
          <div className="glass-card">
            <div className="page-header-row" style={{ marginBottom: '12px' }}>
              <div>
                <h2 style={{ margin: '0 0 4px', fontSize: '1.15rem', color: 'var(--heading-color)' }}>
                  📋 Контекст компанії, інтерв’юера та попередніх етапів
                </h2>
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--slate-700)' }}>
                  Gemini автозаповнить поля про компанію та згенерує можливі проєкти команди. Якщо модель не знає фактів — чесно поставить <strong>N/A</strong>, щоб ви могли підправити вручну.
                </p>
              </div>
              <div className="inline-action-row" style={{ gap: '8px' }}>
                {activeVacancyObj?.isCustom && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={isSavingFactsToVacancy}
                    onClick={handleSaveFactsToVacancy}
                  >
                    {isSavingFactsToVacancy ? '⏳...' : '💾 Зберегти факти у вакансію'}
                  </button>
                )}
                <button
                  type="button"
                  className="btn-primary"
                  disabled={isGeneratingDossier}
                  onClick={handleGenerateDossier}
                >
                  {isGeneratingDossier
                    ? '⏳ Оновлюємо досьє та проєкти...'
                    : dossier
                    ? '🔄 Оновити досьє з новими фактами (AI)'
                    : '🔎 Автозаповнити про компанію + проєкти (AI)'}
                </button>
              </div>
            </div>

            {factsSaveNotice && (
              <div
                style={{
                  background: factsSaveNotice.startsWith('⚠️') ? 'var(--rose-100)' : 'var(--emerald-100)',
                  color: factsSaveNotice.startsWith('⚠️') ? '#9f1239' : '#065f46',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  marginBottom: '12px',
                  fontSize: '0.82rem',
                  fontWeight: 600
                }}
              >
                {factsSaveNotice}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px',
                alignItems: 'flex-end',
                marginBottom: '12px'
              }}
            >
              <div style={{ flex: '1 1 260px' }}>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px' }}>
                  Компанія (підтягнуто з обраної вакансії — можна змінити для пошуку досьє):
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Напр., Sweet Analytics, Grammarly, Monobank..."
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
              </div>
              {activeVacancyObj && (
                <div
                  style={{
                    flex: '1 1 240px',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--sky-200)',
                    fontSize: '0.8rem',
                    color: 'var(--slate-700)'
                  }}
                >
                  <strong>📌 Обрана вакансія:</strong> {activeVacancyObj.title} ({activeVacancyObj.track},{' '}
                  {activeVacancyObj.seniority})
                </div>
              )}
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px' }}>
                📝 Нотатки з попередньої співбесіди / звіт Read AI (іде в контекст генерації питань та Тренування):
              </label>
              <textarea
                className="textarea-field"
                rows={3}
                placeholder="Вставте коментарі рекрутера, фідбек або транслітерацію з Read AI: який буде формат (live coding, бізнес-кейс, system design), які теми радили повторити, на чому акцент..."
                value={previousInterviewNotes}
                onChange={(e) => handleNotesChange(e.target.value)}
              />
            </div>

            {/* Вибір і додавання власних скілів у фокус співбесіди */}
            <div style={{ marginBottom: '14px' }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '6px 12px', fontSize: '0.8rem', marginBottom: showInterviewSkillPicker ? '10px' : 0 }}
                onClick={() => setShowInterviewSkillPicker((v) => !v)}
              >
                🎛️ Скіли для співбесіди ({selectedSkillIds.length}) — додати / прибрати {showInterviewSkillPicker ? '▲' : '▼'}
              </button>
              {showInterviewSkillPicker && (
                <SkillSelectorChips
                  skillsCatalog={skillsCatalog}
                  selectedSkillIds={selectedSkillIds}
                  onToggleSkill={toggleInterviewSkill}
                  onResetToVacancy={() =>
                    setSelectedSkillIds((activeVacancyObj?.requiredSkills || []).map((rs) => rs.skillId))
                  }
                  onRefresh={onRefresh}
                  onSkillAdded={(newId) =>
                    setSelectedSkillIds((prev) => (prev.includes(newId) ? prev : [...prev, newId]))
                  }
                  label="Оберіть або додайте власні скіли, по яких інтерв’юер генеруватиме питання на співбесіді:"
                />
              )}
            </div>

            {dossierError && (
              <div
                style={{
                  background: 'var(--rose-100)',
                  border: '1px solid rgba(225, 29, 72, 0.35)',
                  color: '#9f1239',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  marginBottom: '12px',
                  fontSize: '0.84rem',
                  fontWeight: 600
                }}
              >
                ⚠️ {dossierError}
              </div>
            )}

            {/* Редаговані поля про компанію та інтерв'юера (автозаповнені Gemini або N/A) */}
            <div
              style={{
                borderTop: '1px solid var(--sky-200)',
                paddingTop: '14px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  marginBottom: '10px'
                }}
              >
                <strong style={{ fontSize: '0.9rem', color: 'var(--heading-color)' }}>
                  🏢 Профіль компанії та інтерв’юера (можна редагувати вручну):
                </strong>
                {dossier && (
                  <span className="status-pill claimed" style={{ fontSize: '0.75rem' }}>
                    {dossier.engine === 'gemini-llm'
                      ? '✨ Заповнено Gemini (невідоме = N/A)'
                      : 'ℹ️ Офлайн-режим (невідоме = N/A)'}
                  </span>
                )}
              </div>

              <div className="grid-2">
                {COMPANY_PROFILE_FIELDS.map((field) => {
                  const val = companyProfile[field.key];
                  const isNA = val === null || val === undefined || String(val).trim() === '';
                  return (
                    <div key={field.key}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '4px',
                          gap: '6px'
                        }}
                      >
                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--slate-700)' }}>
                          {field.label}
                        </label>
                        {isNA && (
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              padding: '1px 7px',
                              borderRadius: '999px',
                              background: 'var(--amber-100)',
                              color: '#92400e'
                            }}
                          >
                            N/A
                          </span>
                        )}
                      </div>
                      {field.multiline ? (
                        <textarea
                          className="textarea-field"
                          rows={2}
                          style={{ fontSize: '0.84rem' }}
                          placeholder="N/A — немає перевірених даних, впишіть за потреби..."
                          value={val || ''}
                          onChange={(e) => handleCompanyProfileChange(field.key, e.target.value)}
                        />
                      ) : (
                        <input
                          type="text"
                          className="input-field"
                          style={{ fontSize: '0.84rem' }}
                          placeholder="N/A — впишіть вручну за потреби..."
                          value={val || ''}
                          onChange={(e) => handleCompanyProfileChange(field.key, e.target.value)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Блок 2: Згенеровані можливі проєкти команди + пастки та самопрезентація */}
          {dossier && (
            <div className="glass-card">
              <div className="page-header-row" style={{ marginBottom: '12px' }}>
                <div>
                  <h3 style={{ margin: '0 0 3px', color: 'var(--heading-color)' }}>
                    🚀 Можливі проєкти команди — оберіть, під який імітувати співбесіду:
                  </h3>
                  <span style={{ fontSize: '0.82rem', color: 'var(--slate-500)' }}>
                    Питання інтерв’юера та простий лайв-кодинг адаптуються під обраний проєкт.
                  </span>
                </div>
                {selectedProject && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                    onClick={() => setSelectedProjectId(null)}
                  >
                    Без прив’язки до проєкту
                  </button>
                )}
              </div>

              <div className="grid-2" style={{ marginBottom: '16px' }}>
                {(dossier.possibleProjects || []).map((proj) => {
                  const isChosen = proj.id === selectedProjectId;
                  return (
                    <div
                      key={proj.id}
                      className="skill-flag-card"
                      onClick={() => setSelectedProjectId(proj.id)}
                      style={{
                        cursor: 'pointer',
                        border: isChosen ? '2px solid var(--sky-600)' : '1px solid var(--sky-200)',
                        background: isChosen ? 'var(--sky-50)' : 'var(--bg-card)'
                      }}
                    >
                      <div className="page-header-row" style={{ gap: '8px' }}>
                        <strong style={{ fontSize: '0.94rem', color: 'var(--heading-color)' }}>
                          {proj.title}
                        </strong>
                        <span className={`status-pill ${isChosen ? 'verified' : 'claimed'}`} style={{ fontSize: '0.72rem' }}>
                          {isChosen ? '✓ Обрано' : 'Обрати'}
                        </span>
                      </div>
                      <p style={{ margin: '6px 0 4px', fontSize: '0.83rem', color: 'var(--text-main)' }}>
                        {proj.businessGoal}
                      </p>
                      <div style={{ fontSize: '0.76rem', color: 'var(--sky-700)', fontWeight: 600 }}>
                        Стек / Дані: {proj.stackOrData}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--slate-500)', marginTop: '3px' }}>
                        Виклик: {proj.mainChallenge}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Стратегія підготовки: пастки + самопрезентація */}
              <div style={{ borderTop: '1px solid var(--sky-200)', paddingTop: '12px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '5px 12px', fontSize: '0.8rem', marginBottom: showStrategyBox ? '12px' : 0 }}
                  onClick={() => setShowStrategyBox((v) => !v)}
                >
                  🎯 Стратегія: Пастки по резюме та варіанти самопрезентації {showStrategyBox ? '▲' : '▼'}
                </button>

                {showStrategyBox && (
                  <div className="grid-2">
                    <div className="skill-flag-card">
                      <h4 style={{ margin: '0 0 8px', fontSize: '0.9rem', color: 'var(--rose-600)' }}>
                        ⚠️ «Пастки» й прискіпливі питання інтерв’юера
                      </h4>
                      <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.82rem', color: 'var(--text-main)' }}>
                        {(dossier.trapQuestions || []).map((t, i) => (
                          <li key={i} style={{ marginBottom: '5px' }}>
                            {t}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="skill-flag-card">
                      <h4 style={{ margin: '0 0 8px', fontSize: '0.9rem', color: 'var(--emerald-600)' }}>
                        💬 Як сильно презентувати свій досвід (Pitch)
                      </h4>
                      <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.82rem', color: 'var(--text-main)' }}>
                        {(dossier.pitchOptions || []).map((p, i) => (
                          <li key={i} style={{ marginBottom: '5px' }}>
                            {p}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Блок 3: Запуск Google Meet дзвінка */}
          <div className="glass-card glass-card-strong" style={{ textAlign: 'center', padding: '24px 20px' }}>
            <div style={{ width: '140px', maxWidth: '45%', margin: '0 auto' }}>
              <RecruiterAvatar frownLevel={0} waitSeconds={0} isSpeaking={false} />
            </div>
            <h2 style={{ margin: '8px 0 6px', color: 'var(--heading-color)' }}>
              Готовий(а) почати імітовану співбесіду?
            </h2>
            <p style={{ maxWidth: '580px', margin: '0 auto 16px', color: 'var(--slate-700)', fontSize: '0.9rem' }}>
              {selectedProject
                ? `Співбесіда пройде у контексті проєкту «${selectedProject.title}» (${companyName || activeVacancyObj?.company}). `
                : ''}
              Відкриється вікно Google Meet: інтерв’юер реагує на відповіді й затримки, а на практичному етапі поширить вікно для простого лайв-кодингу.
            </p>

            <div className="inline-action-row" style={{ justifyContent: 'center', gap: '12px' }}>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '12px 24px', fontSize: '0.98rem' }}
                disabled={isSending}
                onClick={handleStartCall}
              >
                {isSending ? '⏳ Готуємо співбесіду...' : '🎥 Почати співбесіду'}
              </button>
              <button type="button" className="btn-secondary" onClick={toggleCamera}>
                {cameraOn ? '📷 Камера: Увімкнена' : '📷 Перевірити камеру'}
              </button>
            </div>

            {cameraOn && (
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'center' }}>
                <video ref={videoRef} autoPlay playsInline muted className="meet-preview-video" />
              </div>
            )}

            {(cameraError || micError) && (
              <div style={{ marginTop: '12px', color: 'var(--amber-600)', fontSize: '0.85rem', fontWeight: 600 }}>
                ⚠️ {cameraError || micError}
              </div>
            )}
          </div>
        </div>
      )}

      {/* СТАН 2: ВІКНО GOOGLE MEET */}
      {isCallActive && (
        <div className="gmeet-window-shell">
          {/* Верхня панель вікна Google Meet */}
          <div className="gmeet-window-header">
            <div className="inline-action-row">
              <span className="meet-live-dot" />
              <strong style={{ color: '#f8fafc', fontSize: '0.92rem' }}>
                {meetState.vacancyTitle}
              </strong>
              {meetState.selectedProject && (
                <span className="gmeet-pill">🚀 {meetState.selectedProject.title}</span>
              )}
              <span className="gmeet-pill">
                {meetState.language === 'en' ? '🇬🇧 IT English' : '🇺🇦 Українська'}
              </span>
            </div>

            <div className="inline-action-row">
              <span className="gmeet-pill">
                Етап {Math.min((meetState.currentStepIndex || 0) + 1, meetState.totalSteps || 1)} /{' '}
                {meetState.totalSteps || 1}
              </span>
              <span className="gmeet-pill">⏱ {formatTimer(callSeconds)}</span>
            </div>
          </div>

          {/* Основна сцена Google Meet: або 2 рівні плитки, або Пошарене вікно коду + бічна панель учасників */}
          {showSharedScreen ? (
            <div className="gmeet-screenshare-layout">
              {/* Пошарене вікно рекрутера для написання коду */}
              <div className="gmeet-shared-window">
                <div className="gmeet-sharing-banner">
                  <div className="inline-action-row" style={{ gap: '8px' }}>
                    <span className="sharing-dot" />
                    <strong>
                      🖥️ {meetState.recruiterName} демонструє екран — Спільне вікно коду
                    </strong>
                  </div>
                  <span style={{ fontSize: '0.76rem', opacity: 0.9 }}>
                    Спільне редагування активне ✍️
                  </span>
                </div>

                <div className="gmeet-ide-titlebar">
                  <div className="ide-dots">
                    <span className="dot-red" />
                    <span className="dot-yellow" />
                    <span className="dot-green" />
                  </div>
                  <span className="ide-filename">
                    {meetState.activeStep?.skillId === 'sql_postgres' ? 'query.sql' : 'solution.js'} —{' '}
                    {meetState.activeStep?.title || 'Live Coding'}
                  </span>
                  {meetState.activeStep?.referenceSolution && (
                    <button
                      type="button"
                      className="meet-mini-btn"
                      onClick={() => setSharedCode(meetState.activeStep.referenceSolution)}
                    >
                      ✨ Зразок рішення
                    </button>
                  )}
                </div>

                <div className="gmeet-shared-prompt">
                  <strong>Завдання:</strong> {meetState.activeStep?.prompt}
                </div>

                <textarea
                  className="gmeet-shared-code-editor"
                  rows={9}
                  value={sharedCode}
                  onChange={(e) => setSharedCode(e.target.value)}
                  placeholder="// Пишіть код прямо у пошареному вікні рекрутера..."
                />

                <div className="gmeet-shared-footer">
                  <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                    Можете одночасно пояснити рішення голосом (🎙️) або надіслати код кнопкою праворуч
                  </span>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isSending || isRecording || (!sharedCode.trim() && !liveTranscript.trim())}
                    onClick={() =>
                      sendCandidateAnswer({
                        transcript: liveTranscript,
                        codeAnswer: sharedCode
                      })
                    }
                  >
                    {isSending ? '⏳ Перевіряємо...' : '📤 Надіслати код із вікна'}
                  </button>
                </div>
              </div>

              {/* Бічна колонка учасників Google Meet */}
              <div className="gmeet-side-participants">
                {recruiterTile}
                {candidateTile}
              </div>
            </div>
          ) : (
            <div className="meet-stage-grid">
              {recruiterTile}
              {candidateTile}
            </div>
          )}

          {/* Живі субтитри останньої репліки рекрутера прямо внизу вікна Meet */}
          {latestRecruiterMessage && (
            <div className="gmeet-captions-bar">
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#7dd3fc', marginBottom: '3px' }}>
                CC • {meetState.recruiterName}{' '}
                {latestRecruiterMessage.isFollowUp
                  ? '(Уточнення)'
                  : `(${latestRecruiterMessage.skillName})`}
              </div>
              <div style={{ fontSize: '0.94rem', color: '#f8fafc', lineHeight: 1.45 }}>
                {latestRecruiterMessage.text}
              </div>

              {showHintBox && meetState.activeStep?.hint && (
                <div className="gmeet-hint-banner">
                  <strong>💡 Підказка:</strong> {meetState.activeStep.hint}
                </div>
              )}
            </div>
          )}

          {/* Нижня панель керування Google Meet */}
          <div className="gmeet-bottom-dock">
            {!isRecording ? (
              <button
                type="button"
                className="meet-dock-btn mic-ready"
                disabled={isSending}
                onClick={startVoiceRecording}
              >
                🎙️ Говорити
              </button>
            ) : (
              <button
                type="button"
                className="meet-dock-btn mic-recording"
                onClick={stopRecordingAndSend}
              >
                ⏹ Зупинити і відповісти
              </button>
            )}

            <button
              type="button"
              className={`meet-dock-btn gmeet-dark-btn ${cameraOn ? 'active-pill' : ''}`}
              onClick={toggleCamera}
            >
              {cameraOn ? '📷 Камера ON' : '📷 Камера'}
            </button>

            <button
              type="button"
              className={`meet-dock-btn gmeet-dark-btn ${showSharedScreen ? 'active-pill' : ''}`}
              onClick={() => setManualScreenShare((v) => !v)}
              title="Показати або сховати спільне вікно для коду"
            >
              🖥️ {showSharedScreen ? 'Вікно коду ON' : 'Спільне вікно коду'}
            </button>

            <button
              type="button"
              className={`meet-dock-btn gmeet-dark-btn ${ttsMuted ? 'muted-pill' : ''}`}
              onClick={() => {
                if (!ttsMuted) stopSpeechSynthesis();
                setTtsMuted((m) => !m);
              }}
            >
              {ttsMuted ? '🔇 Звук OFF' : '🔊 Звук ON'}
            </button>

            <button
              type="button"
              className="meet-dock-btn gmeet-dark-btn"
              disabled={!meetState.activeStep?.hint}
              onClick={() => {
                setUsedHint(true);
                setShowHintBox(true);
              }}
            >
              💡 Підказка
            </button>

            <button
              type="button"
              className="meet-dock-btn hangup-btn"
              disabled={isSending}
              onClick={handleFinishCall}
            >
              ☎️ Завершити
            </button>
          </div>
        </div>
      )}

      {isCallActive && (cameraError || micError) && (
        <div
          className="glass-card"
          style={{
            marginTop: '12px',
            padding: '10px 14px',
            color: 'var(--rose-600)',
            fontWeight: 600,
            fontSize: '0.86rem'
          }}
        >
          ⚠️ {cameraError || micError}
        </div>
      )}

      {/* Нижній двоколонковий блок під вікном Meet: Субтитри / Стенограма + Живий Флажок Скіла */}
      {isCallActive && (
        <div className="grid-2" style={{ marginTop: '18px', alignItems: 'start' }}>
          <div className="glass-card">
            <h3 style={{ margin: '0 0 10px', fontSize: '1rem', color: 'var(--heading-color)' }}>
              📝 Твоє пояснення (живі субтитри / текст)
            </h3>
            <textarea
              className="textarea-field"
              rows={3}
              placeholder={
                language === 'en'
                  ? 'Click "Speak" in the Meet bar or type your answer here...'
                  : 'Натисни «Говорити» на панелі Meet або напиши відповідь тут...'
              }
              value={liveTranscript}
              onChange={(e) => {
                setLiveTranscript(e.target.value);
                transcriptRef.current = e.target.value;
              }}
            />
            <div className="inline-action-row" style={{ marginTop: '10px', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                {isRecording ? '🔴 Слухаємо голос...' : 'Відповідь одразу оцінюється і рухає брови та флажок'}
              </span>
              <button
                type="button"
                className="btn-primary"
                disabled={
                  isSending ||
                  isRecording ||
                  (!liveTranscript.trim() && !(showSharedScreen && sharedCode.trim()))
                }
                onClick={() =>
                  sendCandidateAnswer({
                    transcript: liveTranscript,
                    codeAnswer: showSharedScreen ? sharedCode : ''
                  })
                }
              >
                {isSending ? '⏳ Аналізуємо...' : 'Надіслати →'}
              </button>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid var(--sky-200)', margin: '16px 0 12px' }} />

            <h4 style={{ margin: '0 0 10px', fontSize: '0.86rem', color: 'var(--slate-500)' }}>
              Стенограма розмови ({meetState.messages?.length || 0})
            </h4>
            <div className="meet-transcript-list">
              {(meetState.messages || []).map((msg) => (
                <div
                  key={msg.id}
                  className={`meet-bubble ${msg.role === 'candidate' ? 'from-candidate' : 'from-recruiter'}`}
                >
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, opacity: 0.78, marginBottom: '3px' }}>
                    {msg.role === 'candidate' ? `${user?.name} (Ви)` : meetState.recruiterName}
                  </div>
                  <div style={{ fontSize: '0.86rem' }}>{msg.text}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Живий флажок скіла (Місце #6 <SkillFlagCard />!) та оцінка останньої відповіді */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {activeSkillObj && (
              <div className="glass-card">
                <h3 style={{ margin: '0 0 10px', fontSize: '1rem', color: 'var(--heading-color)' }}>
                  🚩 Поточний скіл у фокусі міту:
                </h3>
                <SkillFlagCard
                  skillName={activeSkillObj.skillName}
                  category={activeSkillObj.category}
                  masteryScore={activeSkillObj.effectiveMasteryScore}
                  approvalThreshold={activeSkillObj.approvalThreshold || 75}
                  status={activeSkillObj.effectiveStatus}
                  forgottenPoints={activeSkillObj.forgottenPoints}
                  seasonConfirmations={activeSkillObj.seasonConfirmations}
                  daysUntilSeasonExpiry={activeSkillObj.daysUntilSeasonExpiry}
                  passedTest={activeSkillObj.passedTest}
                  passedTheory={activeSkillObj.passedTheory}
                  passedCoding={activeSkillObj.passedCoding}
                  knowledgeGaps={activeSkillObj.knowledgeGaps}
                />
              </div>
            )}

            {meetState.lastTurn && (
              <div className="glass-card glass-card-strong">
                <div className="page-header-row" style={{ marginBottom: '10px' }}>
                  <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--heading-color)' }}>
                    📊 Оцінка останньої відповіді
                  </h3>
                  <span
                    className={`status-pill ${
                      meetState.lastTurn.flagMove?.deltaMastery >= 0 ? 'verified' : 'needs_reverification'
                    }`}
                  >
                    Флажок: {meetState.lastTurn.flagMove?.previousMastery}% →{' '}
                    {meetState.lastTurn.flagMove?.newMastery}%
                  </span>
                </div>

                <div className="inline-action-row" style={{ marginBottom: '10px' }}>
                  <span className="stage-chip">
                    Точність: <strong>{Math.round(meetState.lastTurn.scoreRatio * 100)}%</strong>
                  </span>
                  <span className="stage-chip">
                    Комунікація: <strong>{meetState.lastTurn.communicationScore}%</strong>
                  </span>
                </div>

                {meetState.lastTurn.feedback && (
                  <p style={{ margin: '0 0 10px', fontSize: '0.88rem', color: 'var(--slate-700)' }}>
                    {meetState.lastTurn.feedback}
                  </p>
                )}

                <div>
                  {(meetState.lastTurn.mentionedConcepts || []).map((c) => (
                    <span key={c} className="concept-tag hit">
                      ✅ {c}
                    </span>
                  ))}
                  {(meetState.lastTurn.missedConcepts || []).map((c) => (
                    <span key={c} className="concept-tag missed">
                      ❌ Пропущено: {c}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* СТАН 3: ПІДСУМКОВИЙ ФІДБЕК ПІСЛЯ ЗАВЕРШЕННЯ ДЗВІНКА */}
      {meetSummary && (
        <div className="glass-card glass-card-strong">
          <div className="page-header-row" style={{ marginBottom: '16px' }}>
            <div>
              <span className="skill-category-tag">✅ Дзвінок завершено • Підсумковий звіт</span>
              <h2 style={{ margin: '4px 0 0', color: 'var(--heading-color)' }}>
                Фідбек рекрутера: {meetSummary.vacancyTitle}
              </h2>
            </div>
            <span className="status-pill verified" style={{ fontSize: '0.92rem', padding: '6px 14px' }}>
              Загальна оцінка: {meetSummary.overallScore}%
            </span>
          </div>

          <div className="grid-4-stats">
            <div className="stat-tile">
              <span className="stat-tile-label">Технічна точність</span>
              <span className="stat-tile-value">{meetSummary.technicalAccuracy}%</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-label">Комунікація</span>
              <span className="stat-tile-value" style={{ color: 'var(--emerald-600)' }}>
                {meetSummary.communicationScore}%
              </span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-label">Опрацьовано питань</span>
              <span className="stat-tile-value">{meetSummary.turnsCount}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-label">Тривалість міту</span>
              <span className="stat-tile-value">{formatTimer(callSeconds)}</span>
            </div>
          </div>

          <p
            style={{
              background: 'var(--surface-subtle)',
              border: '1px solid var(--sky-200)',
              borderRadius: '14px',
              padding: '14px 16px',
              fontSize: '0.94rem',
              fontWeight: 600,
              color: 'var(--heading-color)',
              marginBottom: '18px'
            }}
          >
            {meetSummary.verdict}
          </p>

          <div className="grid-2" style={{ marginBottom: '18px' }}>
            <div className="skill-flag-card">
              <h4 style={{ margin: '0 0 8px', color: 'var(--emerald-600)' }}>✅ Сильні сторони</h4>
              {meetSummary.strengths.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.86rem' }}>
                  {meetSummary.strengths.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              ) : (
                <span style={{ fontSize: '0.84rem', color: 'var(--slate-500)' }}>
                  Пройдіть більше питань, щоб зафіксувати сильні теми.
                </span>
              )}
            </div>

            <div className="skill-flag-card">
              <h4 style={{ margin: '0 0 8px', color: 'var(--amber-600)' }}>🗺️ Додано у Roadmap</h4>
              {meetSummary.roadmapAdditions.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.86rem' }}>
                  {meetSummary.roadmapAdditions.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              ) : (
                <span style={{ fontSize: '0.84rem', color: 'var(--emerald-600)' }}>
                  Критичних прогалин не виявлено!
                </span>
              )}
            </div>
          </div>

          {/* Детальний звіт по кожному питанню: твоя відповідь + оцінка + зразок сильної відповіді */}
          {(meetSummary.questionReviews || []).length > 0 && (
            <div style={{ marginBottom: '20px' }}>
              <h3 style={{ margin: '0 0 12px', color: 'var(--heading-color)' }}>
                📋 Детальний звіт по питаннях співбесіди ({meetSummary.questionReviews.length})
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {meetSummary.questionReviews.map((rev, idx) => {
                  const scorePct =
                    typeof rev.scorePercent === 'number'
                      ? rev.scorePercent
                      : Math.round((rev.scoreRatio || 0) * 100);
                  const badgeClass =
                    scorePct >= 75 ? 'verified' : scorePct >= 55 ? 'claimed' : 'needs_reverification';

                  return (
                    <div key={idx} className="skill-flag-card" style={{ padding: '14px 16px' }}>
                      <div className="page-header-row" style={{ marginBottom: '8px', gap: '8px' }}>
                        <div style={{ minWidth: 0 }}>
                          <span className="skill-category-tag">
                            Питання #{rev.stepNumber || idx + 1} • {rev.skillName}{' '}
                            {rev.questionType === 'coding' ? '• 💻 Live Coding' : ''}
                          </span>
                          <h4 style={{ margin: '4px 0 0', fontSize: '0.98rem', color: 'var(--heading-color)' }}>
                            {rev.questionTitle || rev.subtopic}
                          </h4>
                        </div>
                        <div className="inline-action-row" style={{ gap: '6px' }}>
                          <span className={`status-pill ${badgeClass}`} style={{ fontSize: '0.82rem' }}>
                            Оцінка: {scorePct}%
                          </span>
                          {rev.communicationScore && (
                            <span className="stage-chip" style={{ fontSize: '0.76rem' }}>
                              Комунікація: {rev.communicationScore}%
                            </span>
                          )}
                        </div>
                      </div>

                      {rev.questionPrompt && (
                        <div
                          style={{
                            fontSize: '0.85rem',
                            color: 'var(--slate-700)',
                            marginBottom: '10px',
                            paddingBottom: '8px',
                            borderBottom: '1px solid var(--sky-200)'
                          }}
                        >
                          <strong>Запитання інтерв’юера:</strong> {rev.questionPrompt}
                        </div>
                      )}

                      {/* Відповідь кандидата */}
                      <div
                        style={{
                          background: 'var(--surface-subtle)',
                          borderRadius: '10px',
                          padding: '10px 12px',
                          marginBottom: '10px',
                          fontSize: '0.86rem'
                        }}
                      >
                        <div style={{ fontWeight: 700, color: 'var(--heading-color)', marginBottom: '4px' }}>
                          🗣️ Твоя відповідь:
                        </div>
                        <div style={{ color: 'var(--text-main)', whiteSpace: 'pre-wrap' }}>
                          {rev.candidateAnswer || '—'}
                        </div>
                        {rev.candidateCode && (
                          <pre
                            className="code-editor-field"
                            style={{ marginTop: '8px', marginBottom: 0, fontSize: '0.78rem', overflowX: 'auto' }}
                          >
                            {rev.candidateCode}
                          </pre>
                        )}
                      </div>

                      {/* Коментар і концепти */}
                      {(rev.feedback || (rev.mentionedConcepts || []).length > 0 || (rev.missedConcepts || []).length > 0) && (
                        <div style={{ marginBottom: '10px' }}>
                          {rev.feedback && (
                            <div style={{ fontSize: '0.84rem', color: 'var(--slate-700)', marginBottom: '6px' }}>
                              <strong>Коментар:</strong> {rev.feedback}
                            </div>
                          )}
                          <div>
                            {(rev.mentionedConcepts || []).map((c) => (
                              <span key={`h-${c}`} className="concept-tag hit" style={{ fontSize: '0.74rem' }}>
                                ✅ {c}
                              </span>
                            ))}
                            {(rev.missedConcepts || []).map((c) => (
                              <span key={`m-${c}`} className="concept-tag missed" style={{ fontSize: '0.74rem' }}>
                                ❌ Пропущено: {c}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Зразок сильної відповіді */}
                      {rev.referenceSolution && (
                        <div
                          style={{
                            background: 'var(--emerald-100)',
                            border: '1px solid rgba(5, 150, 105, 0.3)',
                            borderRadius: '10px',
                            padding: '10px 12px',
                            fontSize: '0.84rem',
                            color: '#065f46'
                          }}
                        >
                          <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                            ✨ Зразок сильної відповіді:
                          </div>
                          {rev.questionType === 'coding' ? (
                            <pre
                              style={{
                                margin: 0,
                                fontFamily: 'Menlo, Consolas, monospace',
                                fontSize: '0.78rem',
                                whiteSpace: 'pre-wrap',
                                overflowX: 'auto'
                              }}
                            >
                              {rev.referenceSolution}
                            </pre>
                          ) : (
                            <div style={{ whiteSpace: 'pre-wrap' }}>{rev.referenceSolution}</div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="inline-action-row no-print" style={{ gap: '10px' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setMeetState(null);
                setMeetSummary(null);
              }}
            >
              🔄 Почати нову співбесіду
            </button>
            <button type="button" className="btn-secondary" onClick={() => window.print()}>
              🖨️ Друк / Зберегти PDF
            </button>
            <button type="button" className="btn-secondary" onClick={() => navigate('/roadmap')}>
              ✈️ Відкрити Roadmap
            </button>
            <button type="button" className="btn-secondary" onClick={() => navigate('/profile')}>
              🚩 Переглянути оновлені скіли
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
