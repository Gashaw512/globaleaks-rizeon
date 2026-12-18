import {Component} from "@angular/core";
import {FormsModule} from "@angular/forms";

type Message = {
  role: "assistant" | "visitor";
  text: string;
};

@Component({
  selector: "src-help-chat",
  templateUrl: "./help-chat.component.html",
  standalone: true,
  imports: [FormsModule]
})
export class HelpChatComponent {
  isOpen = false;
  draft = "";
  suggestionsOpen = false;
  messages: Message[] = [
    {
      role: "assistant",
      text: "Welcome. I can guide you through using this reporting channel and explain the general reporting process. What would you like to know?"
    }
  ];

  readonly topics = [
    "What can I report?",
    "Can I report anonymously?",
    "How does reporting work?",
    "How can I follow up?"
  ];

  ask(question: string): void {
    const value = question.trim();
    if (!value) return;

    this.messages = [
      ...this.messages,
      {role: "visitor", text: value},
      {role: "assistant", text: this.replyTo(value)}
    ];
    this.draft = "";
    this.suggestionsOpen = false;
  }

  private replyTo(question: string): string {
    const q = question.toLocaleLowerCase();

    if (/(anonymous|anonymity|identity|name|identified|private|confidential)/.test(q)) {
      return "The reporting form will show the available identity and confidentiality options. Review those options before submitting. Avoid including identifying details in your report unless they are relevant to the concern. I cannot guarantee anonymity beyond the protections and choices described by the platform.";
    }

    if (/(how.*(start|submit|send)|start.*report|submit|submission|process|step)/.test(q)) {
      return "To begin, use the reporting button on this page. Follow each step in the form, provide the information requested, and review your answers before submitting. If a disclaimer appears, read it and follow its instructions. This chat is only a guide; submit your concern through the reporting form.";
    }

    if (/(follow|status|track|receipt|access code|return|check.*report|update)/.test(q)) {
      return "After submission, the platform may provide a receipt or access details for returning to your report. Keep those details somewhere private and follow the instructions shown at the end of the submission. Do not share your receipt or access code in this chat.";
    }

    if (/(evidence|file|document|photo|attachment|upload)/.test(q)) {
      return "If the reporting form allows attachments, provide only material that is relevant and that you are permitted to share. Check files for unrelated personal information before uploading. Never put evidence or confidential documents into this help chat.";
    }

    if (/(safe|secure|security|protect|privacy|data)/.test(q)) {
      return "Use the official reporting website and follow the security guidance displayed by the platform. The help assistant is separate from the reporting process and does not receive or submit reports. Please do not enter names, account details, evidence, or other sensitive information here.";
    }

    if (/(contact|support|person|human|policy|help)/.test(q)) {
      return "For advice about a specific situation or the organization's policy, use the official contact or support channel published by the organization. I can explain the general steps on this page, but I cannot access reports or connect you to an investigator.";
    }

    if (/(what can|which|type|kind|report|fraud|corruption|misconduct|concern)/.test(q)) {
      return "This channel is intended for concerns covered by the organization's whistleblowing policy, such as suspected fraud, corruption, misconduct, or other serious workplace concerns. If you are unsure whether something is in scope, check the published policy. Share information you believe is accurate and relevant.";
    }

    return "I can help with general questions about what to report, anonymity and privacy, starting a report, attaching supporting information, or following up after submission. Please choose one of the suggested topics. Do not share personal or report details in this chat.";
  }
}
