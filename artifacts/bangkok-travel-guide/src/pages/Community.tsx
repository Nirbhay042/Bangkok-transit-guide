import { useEffect, useState, type FormEvent } from 'react';
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Check, MessageCircle, Pencil, Send, Trash2, Users, X } from 'lucide-react';
import {
  getGetPointsQueryKey,
  getListForumCommentsQueryKey,
  getListForumPostsQueryKey,
  listForumComments,
  useCreateForumComment,
  useCreateForumPost,
  useDeleteForumPost,
  useListForumPosts,
  useUpdateForumPost,
  type ForumCommentList,
} from '@workspace/api-client-react';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';
import { ReportControl } from '../components/ReportControl';
import { useAuth } from '../lib/auth-client';
import { useLanguage } from '../i18n/LanguageProvider';

const topics = [
  'All notes',
  'Getting around',
  'First visit questions',
  'Food & drink',
  'Stays & neighborhoods',
  'Local etiquette',
  'Metro',
  'Airports',
];
const postTopics = topics.slice(1);
const POST_EDIT_WINDOW_MS = 10 * 60 * 1000;
const mentionFor = (authorName: string) => `@${authorName.trim().replace(/\s+/g, '_')}`;

export default function Community() {
  const { locale } = useLanguage();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const cache = useQueryClient();
  const [topic, setTopic] = useState('All notes');
  const [selectedPost, setSelectedPost] = useState<number | null>(null);
  const [replyFocusPost, setReplyFocusPost] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [postTopic, setPostTopic] = useState('');
  const [reply, setReply] = useState('');
  const [editingPost, setEditingPost] = useState<number | null>(null);
  const [editBody, setEditBody] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [deleteErrorPost, setDeleteErrorPost] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const params = topic === 'All notes' ? { limit: 60 } : { topic, limit: 60 };
  const posts = useListForumPosts(params, {
    query: {
      enabled: Boolean(isLoaded && isSignedIn),
      queryKey: getListForumPostsQueryKey(params),
    },
    request: { credentials: 'include' },
  });
  const comments = useInfiniteQuery({
    queryKey: getListForumCommentsQueryKey(selectedPost ?? 0),
    enabled: Boolean(isLoaded && isSignedIn && selectedPost),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => listForumComments(
      selectedPost ?? 0,
      { limit: 30, cursor: pageParam },
      { credentials: 'include', signal },
    ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const replies = comments.data?.pages.flatMap((page) => page.comments) ?? [];
  const createPost = useCreateForumPost({ request: { credentials: 'include' } });
  const createComment = useCreateForumComment({ request: { credentials: 'include' } });
  const updatePost = useUpdateForumPost({ request: { credentials: 'include' } });
  const deletePost = useDeleteForumPost({ request: { credentials: 'include' } });

  useEffect(() => {
    const refreshNow = () => setNow(Date.now());
    const nextExpiry = posts.data?.posts
      .filter((post) => post.userId === userId)
      .map((post) => new Date(post.createdAt).getTime() + POST_EDIT_WINDOW_MS)
      .filter((expiry) => expiry > now)
      .sort((a, b) => a - b)[0];
    const timeout = nextExpiry
      ? window.setTimeout(refreshNow, Math.max(1, nextExpiry - now))
      : undefined;
    window.addEventListener('focus', refreshNow);
    document.addEventListener('visibilitychange', refreshNow);
    return () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      window.removeEventListener('focus', refreshNow);
      document.removeEventListener('visibilitychange', refreshNow);
    };
  }, [now, posts.data?.posts, userId]);

  useEffect(() => {
    if (replyFocusPost === null || selectedPost !== replyFocusPost) return;
    const input = document.getElementById(`reply-input-${replyFocusPost}`);
    if (!(input instanceof HTMLInputElement)) return;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    setReplyFocusPost(null);
  }, [replyFocusPost, selectedPost]);

  if (!isLoaded) return <div className="page-shell"><LoadingPanel /></div>;
  if (!isSignedIn) {
    return (
      <AppShell
        eyebrow="Traveler community"
        title="Community"
        intro="Sign in to read and share conversations with other travelers."
        className="community-page"
      >
        <SignInNudge>Sign in to open the traveler community.</SignInNudge>
      </AppShell>
    );
  }

  function submitPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = message.trim();
    if (body.length < 10 || createPost.isPending) return;
    const title = body.slice(0, 160).trim();
    createPost.mutate(
      { data: { title, body, topic: postTopic || 'All notes' } },
      {
        onSuccess: () => {
          cache.invalidateQueries({ queryKey: getListForumPostsQueryKey() });
          cache.invalidateQueries({ queryKey: getGetPointsQueryKey() });
          setMessage('');
          setPostTopic('');
        },
      },
    );
  }

  function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPost || reply.trim().length < 2 || createComment.isPending) return;
    const post = posts.data?.posts.find((item) => item.id === selectedPost);
    const mention = post ? mentionFor(post.authorName) : '';
    if (mention && reply.trim() === mention) return;
    createComment.mutate(
      { id: selectedPost, data: { body: reply.trim() } },
      {
        onSuccess: async () => {
          const key = getListForumCommentsQueryKey(selectedPost);
          await cache.cancelQueries({ queryKey: key });
          // Keep the cursor history intact, but refresh only the newest page.
          cache.setQueryData<InfiniteData<ForumCommentList>>(key, (data) => (
            data ? { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) } : data
          ));
          await cache.invalidateQueries({ queryKey: key });
          await cache.invalidateQueries({ queryKey: getListForumPostsQueryKey() });
          cache.invalidateQueries({ queryKey: getGetPointsQueryKey() });
          setReply('');
        },
      },
    );
  }

  function beginEdit(postId: number, body: string, currentTopic: string) {
    setEditingPost(postId);
    setEditBody(body);
    setEditTopic(currentTopic === 'All notes' ? '' : currentTopic);
  }

  function submitPostEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editingPost === null || editBody.trim().length < 10 || updatePost.isPending) return;
    updatePost.mutate(
      {
        id: editingPost,
        data: {
          body: editBody.trim(),
          topic: editTopic || 'All notes',
        },
      },
      {
        onSuccess: () => {
          cache.invalidateQueries({ queryKey: getListForumPostsQueryKey() });
          setEditingPost(null);
          setEditBody('');
          setEditTopic('');
        },
      },
    );
  }

  function deleteOwnPost(postId: number) {
    if (deletePost.isPending || !window.confirm('Delete this post and its replies? This cannot be undone.')) return;
    setDeleteErrorPost(null);
    deletePost.mutate(
      { id: postId },
      {
        onSuccess: () => {
          cache.invalidateQueries({ queryKey: getListForumPostsQueryKey() });
          cache.invalidateQueries({ queryKey: getGetPointsQueryKey() });
          cache.removeQueries({ queryKey: getListForumCommentsQueryKey(postId) });
          if (selectedPost === postId) setSelectedPost(null);
          if (editingPost === postId) setEditingPost(null);
          setDeleteErrorPost(null);
        },
        onError: () => setDeleteErrorPost(postId),
      },
    );
  }

  return (
    <AppShell
      className="community-page"
      eyebrow="Notes from people who have just been"
      title="Ask the small questions."
      intro="Good travel advice is usually specific: which pier, what time to arrive, where to take a breather. Share what you learned."
    >
      <form className="community-message-composer" onSubmit={submitPost} data-testid="form-community-post">
        <label className="sr-only" htmlFor="community-message">Your message</label>
        <textarea
          id="community-message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Share your experience…"
          minLength={10}
          maxLength={4000}
          rows={2}
          aria-describedby="community-message-hint"
          data-testid="input-community-message"
        />
        <span id="community-message-hint" className="sr-only">Write at least 10 characters. A short title will be created from the start of your message.</span>
        <div className="community-composer-footer">
          <div className="community-category-control">
            <label className="sr-only" htmlFor="community-post-topic">Category</label>
            <select
              id="community-post-topic"
              value={postTopic}
              onChange={(event) => setPostTopic(event.target.value)}
              data-testid="select-community-topic"
            >
              <option value="">Category</option>
              {postTopics.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <span className="community-category-hint">Optional</span>
          </div>
          <button
            type="submit"
            className="community-send-button"
            aria-label="Send post"
            title="Send post"
            disabled={message.trim().length < 10 || createPost.isPending}
            data-testid="button-send-community-post"
          >
            <Send size={17} aria-hidden="true" />
          </button>
        </div>
        {createPost.isError && <p className="form-error" role="alert" data-testid="status-community-post-error">We could not post this just now. Please try again.</p>}
      </form>

      <div className="community-intro">
        <Users size={19} aria-hidden="true" />
        <span className="community-count" data-testid="text-community-count">{posts.data?.total ?? 0} field notes</span>
      </div>

      <div className="community-layout">
        <aside className="topic-sidebar" aria-label="Browse by topic">
          <span className="mini-label">BROWSE BY TOPIC</span>
          {topics.map((item) => (
            <button
              key={item}
              type="button"
              className={topic === item ? 'active' : ''}
              aria-pressed={topic === item}
              onClick={() => { setTopic(item); setSelectedPost(null); setReply(''); }}
              data-testid={`button-community-topic-${item.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
            >
              {item}<span>{item === 'All notes' ? posts.data?.total ?? '—' : ''}</span>
            </button>
          ))}
          <div className="community-aside-note">
            <MessageCircle size={16} aria-hidden="true" />
            <p>Recent notes stay useful when they include an area, a time of day and what changed.</p>
          </div>
        </aside>

        <section className="discussion-list" aria-label="Traveler discussions">
          {posts.isLoading ? (
            <LoadingPanel label="Listening for traveler notes" />
          ) : posts.isError ? (
            <ErrorPanel message="The community notes did not load." retry={() => posts.refetch()} />
          ) : (posts.data?.posts.length ?? 0) === 0 ? (
            <div className="empty-panel" data-testid="empty-community-feed">
              <MessageCircle size={24} aria-hidden="true" />
              <h2>Quiet for the moment.</h2>
              <p>Be the first to leave a practical note for the next traveler.</p>
            </div>
          ) : posts.data?.posts.map((post) => (
            <article
              key={post.id}
              className={`discussion-card ${selectedPost === post.id ? 'selected' : ''}`}
              data-testid={`card-discussion-${post.id}`}
            >
              <div className="discussion-post-content">
                <div className="discussion-header">
                  <div className="discussion-author-line">
                    <span className="avatar-initial" aria-hidden="true">{post.authorName.slice(0, 1)}</span>
                    <span className="discussion-author" translate="no">{post.authorName}</span>
                    <span className="topic-pill" translate="no">{post.topic}</span>
                    <time className="discussion-date" dateTime={post.createdAt}>
                      {new Date(post.createdAt).toLocaleDateString(locale, { month: 'short', day: 'numeric' })}
                    </time>
                  </div>
                  {post.userId === userId && (
                    <div className="discussion-own-actions">
                      {now - new Date(post.createdAt).getTime() < POST_EDIT_WINDOW_MS && (
                        <button
                          type="button"
                          className="discussion-icon-action"
                          aria-label="Edit your post"
                          title="Edit post"
                          onClick={() => beginEdit(post.id, post.body, post.topic)}
                          data-testid={`button-edit-post-${post.id}`}
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="discussion-icon-action discussion-icon-action--delete"
                        aria-label="Delete your post"
                        title="Delete post"
                        disabled={deletePost.isPending}
                        onClick={() => deleteOwnPost(post.id)}
                        data-testid={`button-delete-post-${post.id}`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {editingPost === post.id ? (
                  <form className="discussion-edit-form" onSubmit={submitPostEdit} data-testid={`form-edit-post-${post.id}`}>
                    <label className="sr-only" htmlFor={`edit-post-body-${post.id}`}>Edit your message</label>
                    <textarea
                      id={`edit-post-body-${post.id}`}
                      value={editBody}
                      onChange={(event) => setEditBody(event.target.value)}
                      minLength={10}
                      maxLength={4000}
                      rows={4}
                      data-testid={`input-edit-post-${post.id}`}
                    />
                    <label className="sr-only" htmlFor={`edit-post-topic-${post.id}`}>Category</label>
                    <select
                      id={`edit-post-topic-${post.id}`}
                      value={editTopic}
                      onChange={(event) => setEditTopic(event.target.value)}
                      data-testid={`select-edit-post-topic-${post.id}`}
                    >
                      <option value="">All notes</option>
                      {postTopics.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                    {updatePost.isError && <p className="form-error" role="alert" data-testid={`status-edit-post-error-${post.id}`}>This post could not be edited. The 10-minute edit window may have ended.</p>}
                    <div className="discussion-edit-actions">
                      <button type="button" className="button-secondary" onClick={() => setEditingPost(null)} data-testid={`button-cancel-edit-post-${post.id}`}><X size={14} /> Cancel</button>
                      <button type="submit" className="button-primary" disabled={editBody.trim().length < 10 || updatePost.isPending} data-testid={`button-save-edit-post-${post.id}`}>
                        <Check size={14} /> {updatePost.isPending ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="discussion-body" translate="no">{post.body}</p>
                )}

                <div className="discussion-actions">
                  <button
                    type="button"
                    className="discussion-reply-action"
                    aria-expanded={selectedPost === post.id}
                    aria-label={`Reply to ${post.authorName}'s post`}
                    onClick={() => {
                      setSelectedPost(post.id);
                      setReply(`${mentionFor(post.authorName)} `);
                      setReplyFocusPost(post.id);
                    }}
                    data-testid={`button-open-discussion-${post.id}`}
                  >
                    Reply
                  </button>
                  <button
                    type="button"
                    className="reply-count"
                    aria-expanded={selectedPost === post.id}
                    aria-label={`${selectedPost === post.id ? 'Hide' : 'Show'} ${post.replyCount} replies`}
                    onClick={() => {
                      setSelectedPost(selectedPost === post.id ? null : post.id);
                      setReplyFocusPost(null);
                      setReply('');
                    }}
                    data-testid={`button-toggle-replies-${post.id}`}
                  >
                    <MessageCircle size={13} aria-hidden="true" />{post.replyCount} replies
                  </button>
                  <ReportControl targetType="forum_post" targetId={post.id} testId={`post-${post.id}`} />
                </div>
                {deleteErrorPost === post.id && <p className="form-error" role="alert" data-testid={`status-delete-post-error-${post.id}`}>This post could not be deleted. Please try again.</p>}
              </div>

              {selectedPost === post.id && (
                <div className="replies-panel" data-testid={`panel-replies-${post.id}`}>
                  {comments.isLoading ? (
                    <div className="reply-loading" role="status">Loading replies…</div>
                  ) : comments.isError && !comments.data ? (
                    <ErrorPanel message="Replies did not load." retry={() => comments.refetch()} />
                  ) : replies.length === 0 ? (
                    <p className="no-replies" data-testid={`empty-replies-${post.id}`}>No replies yet. A specific answer can make the next day easier.</p>
                  ) : replies.map((comment) => (
                    <div className="comment-row" key={comment.id} data-testid={`comment-${comment.id}`}>
                      <span className="avatar-initial" aria-hidden="true">{comment.authorName.slice(0, 1)}</span>
                      <div className="comment-content">
                        <b translate="no">{comment.authorName}</b>
                        <time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</time>
                        <p translate="no">{comment.body}</p>
                      </div>
                      <ReportControl targetType="forum_comment" targetId={comment.id} testId={`reply-${comment.id}`} />
                    </div>
                  ))}
                  {comments.isFetchNextPageError && <p className="form-error" role="alert">Older replies could not load. Try again.</p>}
                  {comments.hasNextPage && (
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={comments.isFetching}
                      onClick={() => comments.fetchNextPage()}
                      data-testid={`button-load-older-replies-${post.id}`}
                    >
                      {comments.isFetchingNextPage ? 'Loading…' : 'Load older replies'}
                    </button>
                  )}
                  <form className="reply-form" onSubmit={submitReply} data-testid={`form-reply-${post.id}`}>
                    <label className="sr-only" htmlFor={`reply-input-${post.id}`}>Your reply</label>
                    <input
                      id={`reply-input-${post.id}`}
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      placeholder={`Reply to ${mentionFor(post.authorName)}…`}
                      disabled={!isSignedIn || createComment.isPending}
                      minLength={2}
                      maxLength={3000}
                      data-testid={`input-reply-${post.id}`}
                    />
                    <button
                      type="submit"
                      aria-label="Send reply"
                      disabled={!isSignedIn || createComment.isPending || reply.trim().length < 2 || reply.trim() === mentionFor(post.authorName)}
                      data-testid={`button-send-reply-${post.id}`}
                    >
                      <Send size={15} aria-hidden="true" />
                    </button>
                  </form>
                  {createComment.isError && <span className="form-error" role="alert">Your reply could not be sent. Try again.</span>}
                </div>
              )}
            </article>
          ))}
        </section>
      </div>
    </AppShell>
  );
}
