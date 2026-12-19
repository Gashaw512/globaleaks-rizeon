import {Component, ElementRef, ViewChild, AfterViewChecked, OnDestroy} from "@angular/core";
import {FormsModule} from "@angular/forms";

type Message = { role: "assistant" | "visitor"; text: string; };
type Intent = "greeting" | "reporting" | "anonymous" | "privacy" | "process" | "followup" | "evidence" | "technical" | "scope" | "empathy" | "retaliation" | "receipt" | "offtopic";
type KnowledgeEntry = {
  intent: Intent;
  phrases: string[];
  synonyms: string[];
  patterns: RegExp[];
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

  isOpen = false;
  draft = "";
  suggestionsOpen = false;
  isTyping = false;
  confirmFresh = false;
  private shouldScrollToLatest = false;
  private lastIntent: Intent | null = null;
  private pendingClarification: Intent | null = null;
  private clarificationAlternative: Intent | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;

  readonly topics = ["What can I report?", "Can I report anonymously?", "How do I submit a concern?", "How can I follow up?"];
  messages: Message[] = [{
    role: "assistant",
    text: "Hello, and welcome. I can explain this reporting channel, the general steps, and the privacy options described by the platform. You can type a question in your own words. Please don't share details of a specific concern here."
  }];

  private readonly knowledge: KnowledgeEntry[] = [
    { intent: "greeting", phrases: ["hello", "hi there", "hey there", "good morning", "good afternoon", "good evening", "how are you", "are you there", "thank you", "thanks", "who are you", "what can you do", "goodbye", "bye"], synonyms: ["hello", "hi", "hey", "greetings", "thanks", "thank you", "assistant"], patterns: [/^(hi|hey|hello|greetings|good morning|good afternoon|good evening|thanks|thank you|bye|goodbye)$/], answer: "Hello! I'm RizeON's local reporting assistant. I can explain general reporting steps, policy scope, privacy options, attachments, and follow-up. I can't view or submit reports. What would be helpful?" },
    { intent: "reporting", phrases: ["i want to report something", "i want to report", "how do i report", "where can i report", "raise a concern", "make a complaint", "report wrongdoing", "report misconduct", "submit a complaint", "speak up about"], synonyms: ["make a report", "file a report", "raise an issue", "blow the whistle", "report an incident", "complaint", "complain", "misconduct", "wrongdoing"], patterns: [/(want|need|wish|would like) to (make|file|submit|raise) (a )?(report|concern|complaint)/, /(how|where) (can|do|should) i report/, /report (fraud|corruption|abuse|misconduct|wrongdoing)/], answer: "You can begin using the reporting button on this page. It opens the official reporting form, where you can follow the instructions and provide the information requested. You don't need to describe the concern to me here. If you're unsure whether it belongs in this channel, consult the organization's published whistleblowing policy." },
    { intent: "anonymous", phrases: ["can they know who i am", "will they know who i am", "can i report anonymously", "will my identity be revealed", "without giving my name", "can i hide my identity", "is my name required", "do i have to identify myself", "can i leave my name out", "will they find out it was me"], synonyms: ["anonymous", "anonymously", "anonymity", "identity", "identifiable", "identified", "name", "unnamed", "trace me", "find out who i am", "without identification"], patterns: [/(know|see|find out|identify|trace).{0,24}(who i am|my identity|my name)/, /(without|not give|don't give|do not give).{0,20}(name|identity)/], answer: "That's an important question. The reporting form should explain the identity and confidentiality options available for this channel. Please review them before submitting. I can't promise anonymity or protections beyond what the platform and its published policy explicitly provide." },
    { intent: "privacy", phrases: ["is this chat confidential", "can anyone see my chat", "will my report be private", "protect my information", "is it safe to report", "what happens to my data", "who can read what i write here", "is my information protected"], synonyms: ["confidential", "confidentiality", "privacy", "private", "secure", "security", "protect my details", "data protection", "who can read this", "stored", "visible to others"], patterns: [/(is|will|can).{0,20}(chat|conversation|message).{0,20}(private|confidential|stored|seen)/, /(safe|secure) to (use|report|talk)/], answer: "It's sensible to consider privacy before sharing anything. This assistant is separate from the formal reporting process. Please don't enter names, passwords, account details, evidence, or details of a specific concern here. For reporting and privacy protections, rely on the options and policy provided by the platform—not this chat." },
    { intent: "process", phrases: ["what happens when i submit", "what is the reporting process", "how does reporting work", "what are the steps", "what happens after i send it", "how do i start a report", "how do i submit a concern"], synonyms: ["submit", "submission", "start a report", "begin reporting", "reporting steps", "form", "send a report", "procedure", "process"], patterns: [/(how|where).{0,20}(start|begin|submit|send).{0,20}(report|concern|form)/, /(what|which).{0,20}(steps|process|procedure)/], answer: "Start with the reporting button on this page. The form guides you through the steps and any instructions or disclaimer shown by the platform. Review your answers before submitting. I can explain the general process, but I can't see or handle your report." },
    { intent: "followup", phrases: ["how can i follow up", "check my report status", "track my submission", "where is my receipt", "how do i return to my report", "what happens after reporting", "how do i get an update"], synonyms: ["follow up", "status", "track", "receipt", "access code", "return to report", "update", "response", "after submission", "check progress"], patterns: [/(check|see|know).{0,20}(report|submission).{0,20}(status|progress|update)/, /(after|once).{0,20}(submit|send|file).{0,20}(report|concern)/], answer: "The platform may provide a receipt or access details after submission. Follow the instructions shown at the end and keep any access information private. Don't share a receipt or access code here. I can't check report status or tell you what action has been taken." },
    { intent: "evidence", phrases: ["can i attach files", "upload evidence", "what documents should i provide", "can i send photos", "attach a document to report"], synonyms: ["evidence", "attachment", "attach", "upload", "file", "document", "photo", "picture", "proof", "supporting material"], patterns: [/(can|should).{0,20}(attach|upload|include|send).{0,20}(file|document|photo|evidence)/], answer: "If the reporting form offers attachments, provide only information relevant to your concern and that you're permitted to share. Check files for unrelated personal or sensitive information before uploading. Please don't send evidence or confidential documents through this help chat." },
    { intent: "technical", phrases: ["the form does not work", "i cannot submit", "button is broken", "page is not loading", "technical problem", "i lost my access code"], synonyms: ["error", "broken", "loading", "doesn't work", "does not work", "problem", "issue", "failed", "failure", "technical trouble", "access code lost"], patterns: [/(can't|cannot|unable to).{0,20}(open|load|submit|send|access)/, /(page|button|form).{0,20}(broken|not working|failed)/], answer: "I'm sorry you're having trouble. Read any error message shown by the reporting platform and use the organization's official support channel if one is provided. Avoid sending passwords, report contents, access codes, or sensitive screenshots here. I can't troubleshoot a specific submission or recover report credentials." },
    { intent: "scope", phrases: ["what can i report", "what kind of concern", "is this misconduct", "does fraud belong here", "what is whistleblowing for"], synonyms: ["fraud", "corruption", "bribery", "misconduct", "wrongdoing", "abuse", "irregularity", "scope", "eligible concern", "what qualifies"], patterns: [/(can|should|may) i report.{0,30}(fraud|corruption|abuse|misconduct|wrongdoing)/, /(what|which).{0,20}(concern|incident|issue).{0,20}(report|covered|allowed)/], answer: "This channel is for concerns covered by the organization's whistleblowing policy. Examples may include suspected fraud, corruption, misconduct, or other serious wrongdoing, but the exact scope depends on that policy. Consult the published policy if you're unsure whether your concern belongs here." },
    { intent: "empathy", phrases: ["i am afraid to report", "i'm scared", "this is difficult", "i am worried", "i don't know what to do", "i feel uncomfortable reporting"], synonyms: ["afraid", "scared", "fear", "worried", "nervous", "difficult", "uncomfortable", "stress", "pressure", "retaliation", "anxious"], patterns: [/(i am|i'm|feel|feeling).{0,20}(scared|afraid|worried|nervous|uncomfortable|anxious)/, /(don't|do not) know what to do/], answer: "It's understandable to feel worried about raising a concern. You don't have to share the details with me, and there's no pressure to submit anything. I can explain the general process or the privacy options described by the platform. What would help you feel clearer about your choices?" },
    { intent: "retaliation", phrases: ["will i face retaliation", "what if they punish me", "can i be fired for reporting", "i am worried about retaliation", "protection from retaliation"], synonyms: ["retaliation", "retaliate", "reprisal", "punished", "punishment", "fired", "dismissed", "threatened", "revenge"], patterns: [/(afraid|worried|fear).{0,25}(retaliation|reprisal|punishment|being fired)/, /(can|will|could).{0,20}(fire|dismiss|punish|retaliate).{0,20}(report|reporting|me)/], answer: "It is understandable to be concerned about possible retaliation. The protections available depend on the organization's policy and applicable rules. Please read the published whistleblowing policy and any protections it describes. I can't guarantee a particular outcome or provide case-specific advice, and you don't need to share details here." },
    { intent: "receipt", phrases: ["what is a report receipt", "what is my access code for", "how do i use my receipt", "i lost my report receipt", "can you recover my access code"], synonyms: ["receipt", "access code", "report code", "tracking code", "recover code", "lost code"], patterns: [/(lost|forgot|recover).{0,20}(receipt|access code|report code)/, /(what|how).{0,20}(receipt|access code).{0,20}(use|work|mean)/], answer: "A receipt or access code may let you return to a submitted report, depending on how this channel is configured. Follow the instructions shown by the platform and keep the code private. I can't retrieve, reset, or verify report access details. Never paste a receipt or code into this chat." },
    { intent: "offtopic", phrases: ["what is the weather", "tell me a joke", "who won the game", "write my homework", "what is the loan interest rate"], synonyms: ["weather", "joke", "football score", "game score", "homework", "recipe", "movie", "loan rate", "interest rate", "exchange rate"], patterns: [/(loan|mortgage|deposit).{0,20}(interest|rate)/, /(weather|joke|recipe|movie|homework)/], answer: "I can help with Wegagen's reporting channel, but I don't have reliable information for that topic. I can explain what concerns may be reported, how to use the form, privacy options, attachments, or follow-up." }
  ];

  ngOnDestroy(): void { if (this.pendingTimer) clearTimeout(this.pendingTimer); }

  ngAfterViewChecked(): void {
    if (this.shouldScrollToLatest && this.messageThread) {
      const el = this.messageThread.nativeElement;
      el.scrollTop = el.scrollHeight;
      this.shouldScrollToLatest = false;
    }
  }

  openChat(): void { this.isOpen = true; this.shouldScrollToLatest = true; }
  closeChat(): void { this.isOpen = false; }

  startFresh(): void {
    if (this.pendingTimer) clearTimeout(this.pendingTimer);
    this.pendingTimer = null;
    this.isTyping = false;
    this.draft = "";
    this.suggestionsOpen = false;
    this.confirmFresh = false;
    this.lastIntent = null;
    this.pendingClarification = null;
    this.clarificationAlternative = null;
    this.messages = [{ role: "assistant", text: "Let's start fresh. I can help with general questions about reporting, privacy, or using this channel. Please don't share details of a specific concern here." }];
    this.shouldScrollToLatest = true;
  }

  ask(question: string): void {
    const value = question.trim();
    if (!value || this.isTyping) return;
    this.messages = [...this.messages, { role: "visitor", text: value }];
    if (value.length > 1000) {
      this.messages = [...this.messages, { role: "assistant", text: "I've received your message, but I can only process general questions up to 1,000 characters. Please send a shorter version and keep names, passwords, evidence, and details of a specific concern out of this chat." }];
      this.shouldScrollToLatest = true;
      return;
    }
    this.draft = "";
    this.suggestionsOpen = false;
    this.isTyping = true;
    this.shouldScrollToLatest = true;
    try {
      const response = this.replyTo(value);
      this.messages = [...this.messages, { role: "assistant", text: response }];
    } catch (_) {
      this.messages = [...this.messages, { role: "assistant", text: "Sorry, I couldn't prepare an answer just now. Please try asking in a different way. Keep personal or report details out of this chat." }];
    } finally {
      this.isTyping = false;
      this.pendingTimer = null;
      this.shouldScrollToLatest = true;
    }
  }

  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.ask(this.draft);
    }
  }

  suggestedFollowups(): string[] {
    const suggestions: Partial<Record<Intent, string[]>> = {
      anonymous: ["Can I communicate after submitting?", "How is my information protected?", "How do I start a report?"],
      privacy: ["Can I report anonymously?", "Who can access a report?", "How do I start a report?"],
      process: ["Can I report anonymously?", "What happens after submitting?", "Can I add attachments?"],
      reporting: ["What concerns can I report?", "Can I report anonymously?", "What happens after submitting?"],
      followup: ["How do I use my receipt?", "Can I add more information?", "How is my information protected?"],
      evidence: ["What file types can I attach?", "How do I start a report?", "Can I report anonymously?"],
      scope: ["How do I submit a concern?", "Can I report anonymously?", "What happens after submitting?"],
      retaliation: ["How is my information protected?", "Can I report anonymously?", "What concerns can I report?"],
      receipt: ["How can I follow up?", "Can I add more information?", "How is my information protected?"],
      technical: ["How do I start a report?", "Can I report anonymously?", "How can I follow up?"]
    };
    return suggestions[this.lastIntent ?? "greeting"] ?? ["How does reporting work?", "Can I report anonymously?", "What happens after submitting?"];
  }

  private replyTo(raw: string): string {
    const text = this.normalize(raw);
    if (this.pendingClarification) {
      const choice = this.resolveClarification(text);
      if (choice) {
        this.pendingClarification = null;
        this.clarificationAlternative = null;
        this.lastIntent = choice;
        return this.answerFor(choice);
      }
      this.pendingClarification = null;
      this.clarificationAlternative = null;
    }

    const ranked = this.rankIntents(text);
    const contextual = this.resolveFollowup(text);
    if (ranked.best && ranked.best.score >= 5 && ranked.second && ranked.second.score >= 5 && ranked.best.score - ranked.second.score < 2) {
      this.pendingClarification = ranked.best.intent;
      this.clarificationAlternative = ranked.second.intent;
      return "I want to make sure I understand. Are you asking about " + this.topicLabel(ranked.best.intent) + " or " + this.topicLabel(ranked.second.intent) + "? You can reply with either topic.";
    }
    if (ranked.best && ranked.best.score >= 6 && ranked.best.confidence >= 0.58 && (!ranked.second || ranked.best.score - ranked.second.score >= 1.5)) {
      this.lastIntent = ranked.best.intent;
      return this.answerFor(ranked.best.intent);
    }
    if (contextual && this.isShortFollowup(text)) {
      this.lastIntent = contextual;
      return this.answerFor(contextual);
    }
    if (this.isAmbiguousFollowup(text)) {
      if (this.lastIntent === "process" || this.lastIntent === "followup") return this.answerFor(this.lastIntent);
      return "I can help. Do you mean what happens after you submit a report, or what to expect when you start preparing one?";
    }
    if (this.isGreeting(text)) return this.knowledge.find(k => k.intent === "greeting")!.answer;
    if (this.isEmpathy(text)) return this.knowledge.find(k => k.intent === "empathy")!.answer;
    if (this.isClearlyOfftopic(text)) return this.knowledge.find(k => k.intent === "offtopic")!.answer;
    return "I may not have a reliable answer to that yet. I can help with what concerns this channel covers, starting a report, identity and privacy options, attachments, technical issues, or following up. Which topic would be useful? Please keep personal or report details out of this chat.";
  }

  private rankIntents(text: string): { best: {intent: Intent; score: number; confidence: number} | null; second: {intent: Intent; score: number; confidence: number} | null } {
    const scores = this.knowledge.map(entry => {
      let score = 0;
      for (const phrase of entry.phrases) {
        const p = this.normalize(phrase);
        if (p && this.containsPhrase(text, p)) score += 8 + Math.min(4, p.split(" ").length);
        else if (p && p.split(" ").length >= 3 && this.hasTypoPhraseMatch(text, p)) score += 3.2;
      }
      for (const synonym of entry.synonyms) {
        const s = this.normalize(synonym);
        if (s && this.containsPhrase(text, s)) score += s.includes(" ") ? 3.5 : 2;
        else if (s && s.length >= 5 && this.hasTypoMatch(text, s)) score += 1.5;
      }
      for (const pattern of entry.patterns) if (pattern.test(text)) score += 4.5;
      // Broad single terms are deliberately weak; require a phrase or several independent signals.
      if (entry.intent === "reporting" && /\breport\b/.test(text) && !/(want|how|where|submit|file|make|raise|misconduct|fraud|concern)/.test(text)) score -= 3;
      if (entry.intent === "privacy" && /\bsecure\b/.test(text) && !/(chat|report|data|information|privacy|confidential)/.test(text)) score -= 2;
      return { intent: entry.intent, score, confidence: Math.min(1, score / 12) };
    }).filter(s => s.score > 0).sort((a, b) => b.score - a.score);
    return { best: scores[0] ?? null, second: scores[1] ?? null };
  }

  private answerFor(intent: Intent): string {
    return this.knowledge.find(item => item.intent === intent)?.answer ?? "I can help with general guidance about this reporting channel.";
  }

  private resolveFollowup(text: string): Intent | null {
    if (!this.lastIntent) return null;
    if (/(anonymous|anonymity|identity|name|identify)/.test(text)) return "anonymous";
    if (/(private|confidential|privacy|secure|security)/.test(text)) return "privacy";
    if (/(submit|submission|start|begin|process|steps|form)/.test(text)) return "process";
    if (/(follow|status|track|receipt|access code|return)/.test(text)) return "followup";
    if (/(attach|upload|file|evidence|document)/.test(text)) return "evidence";
    if (/(what can|types|kind|scope|fraud|corruption|misconduct|concern)/.test(text)) return "scope";
    if (/(retaliation|reprisal|punish|fired|dismissed|threat)/.test(text)) return "retaliation";
    if (/(receipt|access code|report code|tracking code)/.test(text)) return "receipt";
    if (this.isShortFollowup(text)) return this.lastIntent;
    return null;
  }

  private isShortFollowup(text: string): boolean {
    return text.length < 45 && /^(and|also|what about|how about|tell me more|more|why|how so|explain|then what|what next|what happens next|can you explain|is that safe|really|okay|ok|yes|no|please)$/.test(text);
  }

  private resolveClarification(text: string): Intent | null {
    const ranked = this.rankIntents(text).best;
    if (ranked && ranked.score >= 5) {
      if (ranked.intent === this.pendingClarification || ranked.intent === this.clarificationAlternative) return ranked.intent;
    }
    if (/^(first|one|the first|that one|option one)$/.test(text)) return this.pendingClarification;
    if (/^(second|two|the second|other one|option two)$/.test(text)) return this.clarificationAlternative;
    if (this.pendingClarification && this.clarificationAlternative) {
      const a = this.topicLabel(this.pendingClarification);
      const b = this.topicLabel(this.clarificationAlternative);
      if (text.includes(this.normalize(a))) return this.pendingClarification;
      if (text.includes(this.normalize(b))) return this.clarificationAlternative;
    }
    return null;
  }

  private topicLabel(intent: Intent): string {
    const labels: Partial<Record<Intent, string>> = {
      reporting: "starting a report", anonymous: "identity and anonymity options", privacy: "privacy and confidentiality",
      process: "the reporting steps", followup: "what happens after submission", evidence: "attachments and evidence",
      technical: "a technical issue", scope: "what concerns can be reported", empathy: "your concerns about reporting",
      retaliation: "protection from retaliation", receipt: "your report receipt or access code"
    };
    return labels[intent] ?? "that topic";
  }

  private isAmbiguousFollowup(text: string): boolean {
    return /^(what happens next|what next|and then|what happens|then what|how about that|what now)$/.test(text);
  }
  private isGreeting(text: string): boolean { return /^(hi|hello|hey|good morning|good afternoon|good evening|greetings|how are you)$/.test(text); }
  private isEmpathy(text: string): boolean { return /\b(i am|i'm|feel|feeling)\b.{0,20}\b(scared|afraid|worried|nervous|anxious|uncomfortable)\b/.test(text); }
  private isClearlyOfftopic(text: string): boolean { return /(loan|mortgage|deposit).{0,20}(interest|rate)|\b(weather|joke|recipe|movie|homework)\b/.test(text); }

  private containsPhrase(text: string, phrase: string): boolean {
    return (" " + text + " ").includes(" " + phrase + " ");
  }
  private hasTypoPhraseMatch(text: string, phrase: string): boolean {
    const expected = phrase.split(" ").filter(word => word.length > 3);
    const actual = text.split(" ");
    if (expected.length < 2) return false;
    const matched = expected.filter(term => actual.some(word => Math.abs(word.length - term.length) <= 1 && this.editDistanceAtMostOne(word, term))).length;
    return matched >= Math.max(2, Math.ceil(expected.length * 0.75));
  }
  private hasTypoMatch(text: string, term: string): boolean {
    return text.split(" ").some(word => word.length >= 4 && Math.abs(word.length - term.length) <= 1 && this.editDistanceAtMostOne(word, term));
  }
  private editDistanceAtMostOne(a: string, b: string): boolean {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else { i++; j++; }
    }
    return edits + (i < a.length || j < b.length ? 1 : 0) <= 1;
  }
  private normalize(value: string): string {
    return value.toLocaleLowerCase()
      .replace(/\b(i am|i'm)\b/g, "i am")
      .replace(/[^a-z0-9\s']/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
}
