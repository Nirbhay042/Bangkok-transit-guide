import { useState, type FormEvent } from 'react';
import { CheckCircle2, Instagram, Send, Star } from 'lucide-react';
import { useSubmitSiteFeedback } from '@workspace/api-client-react';
import { AppShell } from '../components/AppShell';
import './FeedbackPage.css';

const ratingLabels = ['Not good', 'Could be better', 'Okay', 'Very good', 'Excellent'];

export default function FeedbackPage() {
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState('');
  const submitFeedback = useSubmitSiteFeedback({ request: { credentials: 'include' } });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanComment = comment.trim();
    if (rating === null && !cleanComment) {
      setFormError('Choose a star rating or add a comment.');
      return;
    }
    setFormError('');
    submitFeedback.mutate({
      data: {
        ...(rating !== null ? { rating } : {}),
        ...(cleanComment ? { comment: cleanComment } : {}),
      },
    }, {
      onSuccess: () => {
        setSubmitted(true);
        setRating(null);
        setComment('');
      },
      onError: (error) => {
        setFormError(error instanceof Error && /429/.test(error.message)
          ? 'You have sent several ratings recently. Please try again later.'
          : 'We could not submit your feedback. Please try again.');
      },
    });
  }

  return (
    <AppShell
      eyebrow="Contact & Support"
      title="Rate Bangkok Transit Guide"
      intro="Tell us what is working well and what we can improve."
      className="feedback-page"
    >
      <section className="feedback-card" aria-labelledby="feedback-form-title">
        {submitted ? (
          <div className="feedback-success" role="status">
            <CheckCircle2 size={36} aria-hidden="true" />
            <h2 id="feedback-form-title">Thank you for your feedback.</h2>
            <p>Your response has been received and will help us improve the guide.</p>
            <button type="button" className="feedback-secondary" onClick={() => setSubmitted(false)}>
              Send another response
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <fieldset className="feedback-rating">
              <legend id="feedback-form-title">How would you rate your experience?</legend>
              <div className="feedback-stars" role="group" aria-labelledby="feedback-form-title">
                {ratingLabels.map((label, index) => {
                  const value = index + 1;
                  return (
                    <button
                      key={value}
                      type="button"
                      className={`feedback-star${rating !== null && value <= rating ? ' is-selected' : ''}`}
                      aria-label={`${value} ${value === 1 ? 'star' : 'stars'} — ${label}`}
                      aria-pressed={rating === value}
                      onClick={() => setRating(value)}
                      data-testid={`button-feedback-rating-${value}`}
                    >
                      <Star size={34} fill={rating !== null && value <= rating ? 'currentColor' : 'none'} />
                    </button>
                  );
                })}
              </div>
              {rating !== null && <p className="feedback-rating-label">{ratingLabels[rating - 1]}</p>}
            </fieldset>

            <label className="feedback-comment" htmlFor="site-feedback-comment">
              Your comment <span>Optional</span>
              <textarea
                id="site-feedback-comment"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                maxLength={1000}
                rows={5}
                placeholder="What should we keep doing or improve?"
                data-testid="input-feedback-comment"
              />
              <small>{comment.length}/1000</small>
            </label>
            <p className="feedback-privacy-note">You can submit a rating, a comment, or both. No name or email is required.</p>
            {formError && <p className="feedback-error" role="alert">{formError}</p>}
            <button className="feedback-submit" type="submit" disabled={submitFeedback.isPending} data-testid="button-submit-feedback">
              <Send size={16} aria-hidden="true" />
              {submitFeedback.isPending ? 'Submitting…' : 'Submit feedback'}
            </button>
          </form>
        )}
      </section>
      <section className="feedback-social" aria-labelledby="feedback-social-title">
        <h2 id="feedback-social-title">Social</h2>
        <p>Follow Bangkok Transit Guide on Instagram.</p>
        <a
          href="https://www.instagram.com/bangkoktransitguide/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open Bangkok Transit Guide on Instagram"
        >
          <Instagram size={18} aria-hidden="true" />
          @bangkoktransitguide
        </a>
      </section>
    </AppShell>
  );
}
