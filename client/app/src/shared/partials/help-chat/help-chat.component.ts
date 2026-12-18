import {Component, ElementRef, ViewChild, AfterViewChecked, OnDestroy} from "@angular/core";
import {FormsModule} from "@angular/forms";

type Message = {
  role: "assistant" | "visitor";
  text: string;
};

type Intent = "greeting" | "reporting" | "anonymous" | "privacy" | "process" | "followup" | "evidence" | "technical" | "scope" | "empathy" | "offtopic";

type KnowledgeEntry = {
  intent: Intent;
  phrases: string[];
  keywords: string[];
  answer: string;
};

@Component({
  selector: "src-help-chat",
  templateUrl: "./help-chat.component.html",
  standalone: true,
  imports: [FormsModule]
})
export class HelpChatComponent implements AfterViewChecked, OnDestroy {
  @ViewChild("messageThread") private messageThread?: ElementRef<HTMLElement>;
  @ViewChild("chatInput") private chatInput?: ElementRef<HTMLInputElement>;

  isOpen = false;
  draft = "";
  suggestionsOpen = false;
  isTyping = false;
  private shouldScrollToLatest = false;
  private lastIntent: Intent | null = null;\n  private pendingClarification: Intent | null = null;\n  private clarificationAlternative: Intent | null = null;
  private pendingClarification: Intent | null = null;
  private clarificationAlternative: Intent | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;

  readonly topics = [
    "What can I report?",
    "Can I report anonymously?",
    "How do I submit a concern?",
    "How can I follow up?"
  ];

  messages: Message[] = [
    {
      role: "assistant",
      text: "Hello, and welcome. I can help you understand this reporting channel, explain the general steps, and answer questions about privacy. What would you like to know?"
    }
  ];

  private readonly knowledge: KnowledgeEntry[] = [
    {
      intent: "greeting",
      phrases: ["hello", "hi", "hey", "good morning", "good afternoon", "good evening", "how are you"],
      keywords: ["hello", "hi", "hey", "greetings", "morning", "afternoon", "evening"],
      answer: "Hello! I'm here to help you understand the reporting process. What would you like to know?"
    },
    {
      intent: "reporting",
      phrases: ["how do i report", "where can i report", "raise a concern", "make a complaint", "report wrongdoing", "report misconduct", "submit a complaint", "i want to report"],
      keywords: ["report", "complaint", "complain", "misconduct", "wrongdoing", "raise", "speak up", "concern", "submit"],
      answer: "You can begin using the reporting button on this page. It will take you to the official reporting form, where you can follow the steps and provide the information requested. You do not need to explain the situation to me here. If you are unsure whether your concern belongs in this channel, check the organization's published whistleblowing policy."
    },
    {
      intent: "anonymous",
      phrases: ["can i report anonymously", "will they know who i am", "hide my identity", "without my name", "anonymous report", "is my name required"],
      keywords: ["anonymous", "anonymously", "anonymity", "identity", "identifiable", "identified", "name", "unnamed"],
      answer: "That's an important question. The reporting form should show the identity and confidentiality options available for this channel. Please review those options before submitting. I can't promise anonymity or protections beyond what the platform and its published policy explicitly provide."
    },
    {
      intent: "privacy",
      phrases: ["is this chat confidential", "can anyone see my chat", "will my report be private", "protect my information", "is it safe to report", "privacy policy"],
      keywords: ["confidential", "confidentiality", "privacy", "private", "secure", "security", "protect", "data", "chat"],
      answer: "It's sensible to think about privacy before sharing anything. This assistant is separate from the formal reporting process, so please don't enter names, passwords, account details, evidence, or the details of a specific concern here. For actual reporting and privacy protections, rely on the options and policy provided by the reporting platform—not this chat."
    },
    {
      intent: "process",
      phrases: ["what happens when i submit", "what is the reporting process", "how does reporting work", "what are the steps", "what happens after i send it", "how do i start a report"],
      keywords: ["process", "steps", "start", "begin", "submit", "submission", "send", "form", "after", "next"],
      answer: "You can start from the reporting button on this page. The form guides you through the submission steps and any instructions or disclaimer shown by the platform. Review your answers before submitting. This assistant can explain the general process, but it cannot see or handle your report."
    },
    {
      intent: "followup",
      phrases: ["how can i follow up", "check my report status", "track my submission", "where is my receipt", "how do i return to my report", "what happens after reporting"],
      keywords: ["follow", "status", "track", "receipt", "access code", "return", "update", "response", "after submission"],
      answer: "The platform may provide a receipt or access details after you submit. Follow the instructions shown at the end of the reporting process and keep any access information private. Don't share a receipt or access code in this chat. I can't check report status or tell you what action has been taken."
    },
    {
      intent: "evidence",
      phrases: ["can i attach files", "upload evidence", "what documents should i provide", "can i send photos", "attach a document to report"],
      keywords: ["evidence", "attachment", "attach", "upload", "file", "document", "photo", "picture", "proof"],
      answer: "If the reporting form offers attachments, share only information relevant to your concern and that you are permitted to provide. Check files for unrelated personal or sensitive information before uploading. Please don't send evidence or confidential documents through this help chat."
    },
    {
      intent: "technical",
      phrases: ["the form does not work", "i cannot submit", "button is broken", "page is not loading", "technical problem", "i lost my access code"],
      keywords: ["error", "broken", "loading", "doesn't work", "does not work", "problem", "issue", "failed", "failure", "technical", "access code"],
      answer: "I'm sorry you're having trouble. Please read any error message shown by the reporting platform and use the organization's official support channel if one is provided. Avoid sending passwords, report contents, access codes, or screenshots containing sensitive information to this chat. I can't troubleshoot a specific submission or recover report credentials."
    },
    {
      intent: "scope",
      phrases: ["what can i report", "what kind of concern", "is this misconduct", "does fraud belong here", "what is whistleblowing for"],
      keywords: ["what can", "types", "kind", "scope", "fraud", "corruption", "bribery", "misconduct", "concern", "wrongdoing"],
      answer: "This channel is for concerns covered by the organization's whistleblowing policy. Examples may include suspected fraud, corruption, misconduct, or other serious wrongdoing, but the exact scope depends on that policy. Please consult the published policy if you're unsure whether your concern belongs here."
    },
    {
      intent: "empathy",
      phrases: ["i am afraid to report", "i'm scared", "this is difficult", "i am worried", "i don't know what to do", "i feel uncomfortable reporting"],
      keywords: ["afraid", "scared", "fear", "worried", "nervous", "difficult", "uncomfortable", "stress", "pressure", "retaliation"],
      answer: "It can feel difficult to raise a concern, especially when you're unsure what might happen next. You don't need to share the details with me. I can explain the general reporting steps and the privacy options described by the platform. What part of the process are you most concerned about?"
    },
    {
      intent: "offtopic",
      phrases: ["what is the weather", "tell me a joke", "who won the game", "write my homework"],
      keywords: ["weather", "joke", "football", "game score", "homework", "recipe", "movie"],
      answer: "I'm here specifically to help with Wegagen's reporting channel. I may not be the right assistant for that topic, but I can help with reporting, privacy, confidentiality options, or using this platform."
    }
  ];

  ngOnDestroy(): void {
    if (this.pendingTimer) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
  }

  ngAfterViewChecked(): void {
    if (this.shouldScrollToLatest && this.messageThread) {
      const element = this.messageThread.nativeElement;
      element.scrollTop = element.scrollHeight;
      this.shouldScrollToLatest = false;
    }
  }

  openChat(): void {
    this.isOpen = true;
    this.shouldScrollToLatest = true;
  }

  closeChat(): void {
    this.isOpen = false;
  }

  startFresh(): void {
    if (this.pendingTimer) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    this.isTyping = false;
    this.draft = "";
    this.suggestionsOpen = false;
    this.lastIntent = null;\n    this.pendingClarification = null;\n    this.clarificationAlternative = null;
    this.pendingClarification = null;
    this.clarificationAlternative = null;
    this.messages = [{
      role: "assistant",
      text: "Let's start fresh. I can help with general questions about reporting, privacy, or using this channel. Please don't share details of a specific concern here."
    }];
    this.shouldScrollToLatest = true;
  }

  ask(question: string): void {
    const value = question.trim();
    if (!value || this.isTyping) return;

    this.messages = [...this.messages, {role: "visitor", text: value}];
    this.draft = "";
    this.suggestionsOpen = false;
    this.isTyping = true;
    this.shouldScrollToLatest = true;

    this.pendingTimer = setTimeout(() => {
      const response = this.replyTo(value);
      this.messages = [...this.messages, {role: "assistant", text: response}];
      this.isTyping = false;
      this.pendingTimer = null;
      this.shouldScrollToLatest = true;
    }, 320);
  }

  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.ask(this.draft);
    }
  }

  private replyTo(question: string): string {
    const normalized = this.normalize(question);

    if (this.pendingClarification) {
      const clarified = this.resolveClarification(normalized);
      if (clarified) {
        this.pendingClarification = null;
        this.clarificationAlternative = null;
        this.lastIntent = clarified;
        return this.answerFor(clarified, normalized);
      }
      this.pendingClarification = null;
      this.clarificationAlternative = null;
    }

    const followup = this.resolveFollowup(normalized);
    const intent = this.findIntent(normalized);

    if (intent && followup && intent !== followup) {
      this.pendingClarification = intent;
      this.clarificationAlternative = followup;
      return "I want to make sure I answer the right question. Are you asking about " +
        this.topicLabel(intent) + " or " + this.topicLabel(followup) + "?";
    }

    if (intent) {
      this.lastIntent = intent;
      return this.answerFor(intent, normalized);
    }

    if (followup) {
      this.lastIntent = followup;
      return this.answerFor(followup, normalized);
    }

    if (this.isAmbiguousFollowup(normalized)) {
      if (this.lastIntent === "process" || this.lastIntent === "followup") {
        return this.answerFor(this.lastIntent, normalized);
      }
      return "I can help. Are you asking about what happens after submitting a report, or what to expect when you start preparing one?";
    }

    return "I may not have understood that clearly. I can help with what to report, how to start a submission, anonymity and privacy options, attachments, or following up. Which of those would you like to know about? Please keep personal or report details out of this chat.";
  }

  private answerFor(intent: Intent, question: string): string {
    const entry = this.knowledge.find(item => item.intent === intent);
    if (!entry) return "I can help with general guidance about this reporting channel. What would you like to know?";
    if (intent === "greeting") return entry.answer;
    if (intent === "empathy") return entry.answer;
    if (intent === "offtopic") return entry.answer;
    if (intent === "reporting" && /(complaint|complain|wrongdoing|misconduct|concern|speak up|report)/.test(question)) return entry.answer;

    if (intent === "reporting" && /(anonymous|identity|confidential|private)/.test(question)) {
      return this.knowledge.find(item => item.intent === "anonymous")?.answer ?? entry.answer;
    }
    return entry.answer;
  }

  private findIntent(question: string): Intent | null {
    const entries = this.knowledge;
    let bestIntent: Intent | null = null;
    let bestScore = 0;
    let secondScore = 0;

    for (const entry of entries) {
      let score = 0;
      for (const phrase of entry.phrases) {
        const normalizedPhrase = this.normalize(phrase);
        if (question.includes(normalizedPhrase)) score += 5 + normalizedPhrase.split(" ").length;
      }
      for (const keyword of entry.keywords) {
        const normalizedKeyword = this.normalize(keyword);
        if (normalizedKeyword && question.includes(normalizedKeyword)) {
          score += normalizedKeyword.includes(" ") ? 2 : 1;
        }
      }
      if (score > bestScore) {
        secondScore = bestScore;
        bestScore = score;
        bestIntent = entry.intent;
      } else if (score > secondScore) {
        secondScore = score;
      }
    }

    const threshold = bestIntent === "greeting" || bestIntent === "offtopic" ? 2 : 3;
    if (!bestIntent || bestScore < threshold) return null;
    if (secondScore > 0 && bestScore - secondScore < 2) return null;
    return bestIntent;
  }

  private resolveFollowup(question: string): Intent | null {
    if (!this.lastIntent) return null;
    if (/(anonymous|anonymity|identity|name)/.test(question)) return "anonymous";
    if (/(private|confidential|privacy|secure|security)/.test(question)) return "privacy";
    if (/(submit|submission|start|begin|process|steps|form)/.test(question)) return "process";
    if (/(follow|status|track|receipt|access code|return)/.test(question)) return "followup";
    if (/(attach|upload|file|evidence|document)/.test(question)) return "evidence";
    if (/(what can|types|kind|scope|fraud|corruption|misconduct|concern)/.test(question)) return "scope";
    if (/(help|explain|tell me more|more about|and then|what next|why|how so)/.test(question)) return this.lastIntent;
    return null;
  }

  private resolveClarification(question: string): Intent | null {
    const intent = this.findIntent(question);
    if (intent === this.pendingClarification) return intent;
    if (intent === this.clarificationAlternative) return intent;
    if (/^(first|one|the first|that one|option one)$/.test(question)) return this.pendingClarification;
    if (/^(second|two|the second|other one|option two)$/.test(question)) return this.clarificationAlternative;
    return null;
  }

  private topicLabel(intent: Intent): string {
    const labels: Partial<Record<Intent, string>> = {
      reporting: "starting a report",
      anonymous: "anonymous reporting options",
      privacy: "privacy and confidentiality",
      process: "the reporting steps",
      followup: "what happens after submission",
      evidence: "attachments and supporting information",
      technical: "a technical issue",
      scope: "what concerns can be reported",
      empathy: "your concerns about reporting"
    };
    return labels[intent] ?? "that topic";
  }

  private topicLabel(intent: Intent): string {
    const labels: Partial<Record<Intent, string>> = {
      reporting: "starting a report",
      anonymous: "anonymous reporting options",
      privacy: "privacy and confidentiality",
      process: "the reporting steps",
      followup: "what happens after submission",
      evidence: "attachments and supporting information",
      technical: "a technical issue",
      scope: "what concerns can be reported",
      empathy: "your concerns about reporting"
    };
    return labels[intent] ?? "that topic";
  }

  private isAmbiguousFollowup(question: string): boolean {
    return /^(what happens next|what next|and then|what happens|then what|how about that|what now)$/.test(question);
  }

  private normalize(value: string): string {
    return value.toLocaleLowerCase()
      .replace(/[^a-z0-9\s']/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
}
