import {Component, OnInit, inject} from "@angular/core";
import {FormsModule} from "@angular/forms";
import {HttpService} from "@app/shared/services/http.service";
import {TranslatorPipe} from "@app/shared/pipes/translate";

@Component({
  selector: "src-investigator-home",
  standalone: true,
  imports: [FormsModule, TranslatorPipe],
  templateUrl: "./home.component.html"
})
export class InvestigatorHomeComponent implements OnInit {
  private http = inject(HttpService);
  cases: any[] = [];
  selected: any = null;
  note = "";
  messageDraft = "";
  message = "";

  ngOnInit(): void {
    this.loadCases();
  }

  loadCases(): void {
    this.http.investigatorCases().subscribe(cases => {
      this.cases = cases;
      if (this.selected) {
        const current = cases.find(item => item.id === this.selected.id);
        this.selected = current ? this.selected : null;
      }
    });
  }

  open(id: string): void {
    this.http.investigatorCase(id).subscribe({
      next: item => { this.selected = item; this.note = ""; this.message = ""; },
      error: () => { this.selected = null; this.message = "Investigation unavailable"; }
    });
  }

  saveProgress(): void {
    this.http.updateInvestigatorCase(this.selected.id, {status: this.selected.status, findings: this.selected.findings}).subscribe({
      next: () => { this.message = "Investigation updated"; this.loadCases(); },
      error: () => this.message = "Unable to update investigation"
    });
  }

  addNote(): void {
    this.http.addInvestigationNote(this.selected.id, this.note).subscribe({
      next: () => { this.note = ""; this.open(this.selected.id); },
      error: () => this.message = "Unable to add note"
    });
  }

  sendQuestion(): void {
    this.http.sendInvestigatorMessage(this.selected.id, this.messageDraft).subscribe({
      next: () => {
        const id = this.selected.id;
        this.messageDraft = "";
        this.open(id);
      },
      error: () => this.message = "Unable to send question to receiver"
    });
  }

  download(attachment: {id: string, name: string}): void {
    this.http.downloadInvestigationAttachment(this.selected.id, attachment.id).subscribe(blob => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.name;
      link.click();
      URL.revokeObjectURL(url);
    });
  }
}
