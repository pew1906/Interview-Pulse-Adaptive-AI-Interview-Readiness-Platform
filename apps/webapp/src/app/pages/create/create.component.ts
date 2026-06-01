import { Component, inject, signal } from '@angular/core';
import { RouterModule, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { ApiService } from '@services/api.service';

function emailValidator(control: AbstractControl): ValidationErrors | null {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(control.value) ? null : { invalidEmail: true };
}

@Component({
  selector: 'app-create',
  standalone: true,
  imports: [ReactiveFormsModule, RouterModule],
  templateUrl: './create.component.html',
})
export default class CreateComponent {

  formBuilder = inject(FormBuilder);
  apiService = inject(ApiService);
  router = inject(Router);
  status = signal<'init' | 'loading' | 'success'>('init');

  form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, emailValidator]],
    role: ['', [Validators.required, Validators.minLength(2)]],
    experienceLevel: ['', [Validators.required]],
    difficulty: ['', [Validators.required]],
    interviewType: ['', [Validators.required]],
    numberOfQuestions: [10, [Validators.required, Validators.min(1), Validators.max(50)]],
  });

  fieldError(name: string): boolean {
    const ctrl = this.form.get(name);
    return !!(ctrl?.errors && ctrl?.touched);
  }

  onSubmit() {
    if (this.form.valid) {
      const data = this.form.getRawValue();
      this.createSession(data);
    } else {
      this.form.markAllAsTouched();
    }
  }

  createSession(data: {
    name: string;
    email: string;
    role: string;
    experienceLevel: string;
    difficulty: string;
    interviewType: string;
    numberOfQuestions: number;
  }) {
    this.status.set('loading');
    this.apiService.createSimulation(data).subscribe({
      next: (response) => {
        this.router.navigate([`/simulator/${response.id}`]);
        this.status.set('success');
      },
      error: () => {
        this.status.set('init');
      },
    });
  }
}
