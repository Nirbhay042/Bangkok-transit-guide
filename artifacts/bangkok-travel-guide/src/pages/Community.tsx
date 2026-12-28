import { useEffect, useState, type FormEvent } from 'react';
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Check, MessageCircle, Pencil, Send, Trash2, Users, X } from 'lucide-react';
import { Link } from 'wouter';
import {
  getGetPointsQueryKey,
  getListForumCommentsQueryKey,
  getListForumPostsQueryKey,
  listForumComments,
  useCreateForumComment,
  useCreateForumPost,
  useDeleteForumComment,
  useDeleteForumPost,
  useListForumPosts,
  useUpdateForumComment,
  useUpdateForumPost,
  type ForumCommentList,
} from '@workspace/api-client-react';
import { AppShell, ErrorPanel, LoadingPanel } from '../components/AppShell';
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
type CommunityDeleteTarget =
  | { kind: 'post'; id: number; isMine: boolean }
  | { kind: 'reply'; id: number; postId: number; isMine: boolean };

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
  const [editingComment, setEditingComment] = useState<number | null>(null);
  const [editCommentBody, setEditCommentBody] = useState('');
  const [deleteErrorComment, setDeleteErrorComment] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CommunityDeleteTarget | null>(null);
  const [editingPost, setEditingPost] = useState<number | null>(null);
  const [editBody, setEditBody] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [deleteErrorPost, setDeleteErrorPost] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const params = topic === 'All notes' ? { limit: 60 } : { topic, limit: 60 };
  const posts = useListForumPosts(params, {
    query: {
      enabled: isLoaded,
      queryKey: getListForumPostsQueryKey(params),
    },
    request: { credentials: 'include' },
  });
  const comments = useInfiniteQuery({
    queryKey: getListForumCommentsQueryKey(selectedPost ?? 0),
    enabled: Boolean(isLoaded && selectedPost),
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
  const updateComment = useUpdateForumComment({ request: { credentials: 'include' } });
  const deleteComment = useDeleteForumComment({ request: { credentials: 'include' } });

  useEffect(() => {
    const refreshNow = () => setNow(Date.now());
    const editExpiries = [
      ...(posts.data?.posts ?? [])
        .filter((post) => post.userId === userId)
        .map((post) => new Date(post.createdAt).getTime() + POST_EDIT_WINDOW_MS),
      ...(comments.data?.pages.flatMap((page) => page.comments) ?? [])
        .filter((comment) => comment.userId === userId)
        .map((comment) => new Date(comment.createdAt).getTime() + POST_EDIT_WINDOW_MS),
    ];
    const nextExpiry = editExpiries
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
  }, [comments.data?.pages, now, posts.data?.posts, userId]);

  useEffect(() => {
    if (replyFocusPost === null || selectedPost !== replyFocusPost) return;
    const input = document.getElementById(`reply-input-${replyFocusPost}`);
    if (!(input instanceof HTMLInputElement)) return;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    setReplyFocusPost(null);
  }, [replyFocusPost, selectedPost]);

  if (!isLoaded) return <div className="page-shell"><LoadingPanel /></div>;

  function submitPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isSignedIn) return;
    const body = message.trim();
    if (body.length < 2 || createPost.isPending) return;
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
    if (!isSignedIn) return;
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

  function requestPostDelete(postId: number, isMine: boolean) {
    if (deletePost.isPending) return;
    setDeleteErrorPost(null);
    setDeleteTarget({ kind: 'post', id: postId, isMine });
  }

  function requestReplyDelete(commentId: number, postId: number, isMine: boolean) {
    if (deleteComment.isPending) return;
    setDeleteErrorComment(null);
    setDeleteTarget({ kind: 'reply', id: commentId, postId, isMine });
  }

  function confirmCommunityDelete() {
    const target = deleteTarget;
    if (!target) return;

    if (target.kind === 'post') {
      if (deletePost.isPending) return;
      deletePost.mutate(
        { id: target.id },
        {
          onSuccess: () => {
            cache.invalidateQueries({ queryKey: getListForumPostsQueryKey() });
            cache.invalidateQueries({ queryKey: getGetPointsQueryKey() });
            cache.removeQueries({ queryKey: getListForumCommentsQueryKey(target.id) });
            if (selectedPost === target.id) setSelectedPost(null);
            if (editingPost === target.id) setEditingPost(null);
            setDeleteTarget(null);
          },
          onError: () => {
            setDeleteErrorPost(target.id);
            setDeleteTarget(null);
          },
        },
      );
      return;
    }

    if (deleteComment.isPending) return;
    deleteComment.mutate(
      { id: target.id },
      {
        onSuccess: async () => {
          await cache.invalidateQueries({ queryKey: getListForumCommentsQueryKey(target.postId) });
          await cache.invalidateQueries({ queryKey: getListForumPostsQueryKey() });
          await cache.invalidateQueries({ queryKey: getGetPointsQueryKey() });
          if (editingComment === target.id) setEditingComment(null);
          setDeleteTarget(null);
        },
        onError: () => {
          setDeleteErrorComment(target.id);
          setDeleteTarget(null);
        },
      },
    );
  }

  function beginEditComment(commentId: number, body: string) {
    updateComment.reset();
    setEditingComment(commentId);
    setEditCommentBody(body);
  }

  function submitCommentEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editingComment === null || selectedPost === null || editCommentBody.trim().length < 2 || updateComment.isPending) return;
    const postId = selectedPost;
    updateComment.mutate(
      { id: editingComment, data: { body: editCommentBody.trim() } },
      {
        onSuccess: async () => {
          await cache.invalidateQueries({ queryKey: getListForumCommentsQueryKey(postId) });
          setEditingComment(null);
          setEditCommentBody('');
        },
      },
    );
  }

  return (
    <AppShell
      className="community-page"
      eyebrow="Notes from people who have just been"
      title="Ask the small questions."
      intro="Good travel advice is usually specific: which pier, what time to arrive, where to take a breather. Share what you learned."
      hideHeading
    >
      <section className="community-board-intro" aria-label="Community field notes">
        <div>
          <span className="mini-label">FROM THE TRAVELER COMMUNITY</span>
          <h2>Useful details travel well.</h2>
        </div>
        <p>Ask about the small things. Share what worked, what changed, and what the next traveler should know.</p>
      </section>
      {isSignedIn ? <form className="community-message-composer" onSubmit={submitPost} data-testid="form-community-post">
        <div className="community-composer-heading">
          <span className="community-composer-heading__mark" aria-hidden="true"><MessageCircle size={18} /></span>
          <div><b>Leave a field note</b><span>Keep it practical, specific and in your own words.</span></div>
        </div>
        <label className="sr-only" htmlFor="community-message">Your message</label>
        <textarea
          id="community-message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Share your experience…"
          minLength={2}
          maxLength={4000}
          rows={2}
          data-testid="input-community-message"
        />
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
            disabled={message.trim().length < 2 || createPost.isPending}
            data-testid="button-send-community-post"
          >
            <Send size={17} aria-hidden="true" />
          </button>
        </div>
        {createPost.isError && <p className="form-error" role="alert" data-testid="status-community-post-error">We could not post this just now. Please try again.</p>}
      </form> : <div className="signin-nudge"><span>Browse field notes without an account. Sign in to publish a note or reply.</span><Link href={`/sign-in?redirect_url=${encodeURIComponent('/community')}`}>Sign in</Link></div>}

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
                  {(post.userId === userId || post.canDelete) && (
                    <div className="discussion-own-actions">
                      {post.userId === userId && now - new Date(post.createdAt).getTime() < POST_EDIT_WINDOW_MS && (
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
                      {post.canDelete && (
                        <button
                          type="button"
                          className="discussion-icon-action discussion-icon-action--delete"
                          aria-label="Delete post"
                          title={post.userId === userId ? 'Delete your post' : 'Delete this post as admin'}
                          disabled={deletePost.isPending}
                          onClick={() => requestPostDelete(post.id, post.userId === userId)}
                          data-testid={`button-delete-post-${post.id}`}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      )}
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
                  ) : replies.length === 0 ? null : replies.map((comment) => (
                    <div className="comment-row" key={comment.id} data-testid={`comment-${comment.id}`}>
                      <span className="avatar-initial" aria-hidden="true">{comment.authorName.slice(0, 1)}</span>
                      <div className="comment-content">
                        <div className="comment-heading">
                          <b translate="no">{comment.authorName}</b>
                          <time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</time>
                        </div>
                        {editingComment === comment.id ? (
                          <form className="discussion-edit-form comment-edit-form" onSubmit={submitCommentEdit} data-testid={`form-edit-reply-${comment.id}`}>
                            <label className="sr-only" htmlFor={`edit-reply-body-${comment.id}`}>Edit your reply</label>
                            <textarea
                              id={`edit-reply-body-${comment.id}`}
                              value={editCommentBody}
                              onChange={(event) => setEditCommentBody(event.target.value)}
                              minLength={2}
                              maxLength={3000}
                              rows={3}
                              data-testid={`input-edit-reply-${comment.id}`}
                            />
                            {updateComment.isError && <p className="form-error" role="alert" data-testid={`status-edit-reply-error-${comment.id}`}>This reply could not be edited. The 10-minute edit window may have ended.</p>}
                            <div className="discussion-edit-actions">
                              <button type="button" className="button-secondary" onClick={() => { setEditingComment(null); updateComment.reset(); }} data-testid={`button-cancel-edit-reply-${comment.id}`}><X size={14} /> Cancel</button>
                              <button type="submit" className="button-primary" disabled={editCommentBody.trim().length < 2 || updateComment.isPending} data-testid={`button-save-edit-reply-${comment.id}`}>
                                <Check size={14} /> {updateComment.isPending ? 'Saving…' : 'Save'}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <p translate="no">{comment.body}</p>
                        )}
                        {deleteErrorComment === comment.id && <p className="form-error" role="alert" data-testid={`status-delete-reply-error-${comment.id}`}>This reply could not be deleted. Please try again.</p>}
                      </div>
                      <div className="comment-actions">
                        <ReportControl targetType="forum_comment" targetId={comment.id} testId={`reply-${comment.id}`} />
                        {(comment.userId === userId || comment.canDelete) && (
                          <div className="discussion-own-actions">
                            {comment.userId === userId && now - new Date(comment.createdAt).getTime() < POST_EDIT_WINDOW_MS && (
                              <button
                                type="button"
                                className="discussion-icon-action"
                                aria-label="Edit your reply"
                                title="Edit reply"
                                onClick={() => beginEditComment(comment.id, comment.body)}
                                data-testid={`button-edit-reply-${comment.id}`}
                              >
                                <Pencil size={14} aria-hidden="true" />
                              </button>
                            )}
                            {comment.canDelete && (
                              <button
                                type="button"
                                className="discussion-icon-action discussion-icon-action--delete"
                                aria-label="Delete reply"
                                title={comment.userId === userId ? 'Delete your reply' : 'Delete this reply as admin'}
                                disabled={deleteComment.isPending}
                                onClick={() => requestReplyDelete(comment.id, post.id, comment.userId === userId)}
                                data-testid={`button-delete-reply-${comment.id}`}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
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
                  {isSignedIn ? <form className="reply-form" onSubmit={submitReply} data-testid={`form-reply-${post.id}`}>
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
                  </form> : <p className="community-reply-signin">Sign in to reply to this field note. <Link href={`/sign-in?redirect_url=${encodeURIComponent('/community')}`}>Sign in</Link></p>}
                  {createComment.isError && <span className="form-error" role="alert">Your reply could not be sent. Try again.</span>}
                </div>
              )}
            </article>
          ))}
        </section>
      </div>
      {deleteTarget && (
        <div
          className="community-delete-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deletePost.isPending && !deleteComment.isPending) {
              setDeleteTarget(null);
            }
          }}
        >
          <section
            className="community-delete-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="community-delete-title"
            aria-describedby="community-delete-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !deletePost.isPending && !deleteComment.isPending) {
                setDeleteTarget(null);
              }
            }}
          >
            <span className="mini-label">DELETE COMMUNITY CONTENT</span>
            <h2 id="community-delete-title">Confirm deletion</h2>
            <p id="community-delete-description">
              {deleteTarget.kind === 'reply'
                ? deleteTarget.isMine
                  ? 'Do you want to delete your comment?'
                  : 'Do you want to delete this comment as an admin?'
                : deleteTarget.isMine
                  ? 'Do you want to delete your post? All replies to this post will also be deleted.'
                  : 'Do you want to delete this post as an admin? All replies will also be deleted.'}
            </p>
            <div className="community-delete-actions">
              <button
                type="button"
                className="button-secondary"
                autoFocus
                disabled={deletePost.isPending || deleteComment.isPending}
                onClick={() => setDeleteTarget(null)}
                data-testid="button-cancel-community-delete"
              >
                No
              </button>
              <button
                type="button"
                className="community-delete-confirm"
                disabled={deletePost.isPending || deleteComment.isPending}
                onClick={confirmCommunityDelete}
                data-testid="button-confirm-community-delete"
              >
                <Trash2 size={15} aria-hidden="true" />
                {deletePost.isPending || deleteComment.isPending ? 'Deleting…' : 'Yes'}
              </button>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
