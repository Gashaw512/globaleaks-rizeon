import {Component} from "@angular/core";
import {FormsModule} from "@angular/forms";

type ChatMessage = {sender: "assistant" | "visitor"; text: string};

@Component({
  selector: "src-help-chat",
  templateUrl: "./help-chat.component.html",
  standalone: true,
  imports: [FormsModule]
})
export class HelpChatComponent {
  isOpen = false;
  question = "";
  messages: ChatMessage[] = [
    {sender: "assistant", text: "Hello. I can help you understand this reporting channel. Please do not share report details or personal information in this chat."}
  ];

  quickQuestions = [
    "What can I report?",
    "Is this anonymous?",
    "How do I submit a report?",
    "Can I return to my report?"
  ];

  ask(question: string): void {
    const cleanQuestion = question.trim();
    if (!cleanQuestion) return;

    this.messages = [
      ...this.messages,
      {sender: "visitor", text: cleanQuestion},
      {sender: "assistant", text: this.getAnswer(cleanQuestion)}
    ];
    this.question = "";
  }

  private getAnswer(question: string): string {
    const q = question.toLowerCase();

    if (q.includes("anonymous") || q.includes("identity") || q.includes("name") || q.includes("private")) {
      return "This channel is designed to protect the information you provide. Whether you can submit anonymously depends on the options shown in the reporting form. Avoid including identifying details unless they are relevant to your concern.";
    }
    if (q.includes("report") || q.includes("concern") || q.includes("what can")) {
      return "You can use this channel to raise a workplace, conduct, fraud, or other concern covered by your organization’s reporting policy. Share facts you know, and include supporting information only when it is safe and relevant.";
    }
    if (q.includes("submit") || q.includes("start") || q.includes("send") || q.includes("how")) {
      return "Select “Start a Report” on this page. Follow the form step by step, review your answers, and submit when ready. The form may show a disclaimer or additional instructions first.";
    }
    if (q.includes("return") || q.includes("follow") || q.includes("receipt") || q.includes("track") || q.includes("status")) {
      return "After submitting, keep the receipt or access code provided by the platform. It may be needed to return to your report and check for updates. Store it somewhere private.";
    }
    if (q.includes("help") || q.includes("contact") || q.includes("support")) {
      return "I can answer general questions about reporting, privacy, and using this page. For policy-specific advice, consult the organization’s published whistleblowing policy. Please do not paste your report here.";
    }
    return "I can help with the basics: what you can report, anonymity and privacy, how to submit, or how to return to a submitted report. Choose one of the suggested questions below. This chat is a local guide, not the reporting form.";
  }
}
