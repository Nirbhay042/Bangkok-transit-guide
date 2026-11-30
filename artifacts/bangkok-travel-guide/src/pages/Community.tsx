import type { FormEvent } from 'react';
import { useState } from 'react';
import { useAuth } from '../lib/auth-client';
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { ArrowUpRight, MessageCircle, Plus, Send, Users } from 'lucide-react';
import { listForumComments, getListForumCommentsQueryKey, getListForumPostsQueryKey, getGetPointsQueryKey, useCreateForumComment, useCreateForumPost, useListForumPosts, type ForumCommentList } from '@workspace/api-client-react';
import { AppShell, ErrorPanel, LoadingPanel, SignInNudge } from '../components/AppShell';
import { ReportControl } from '../components/ReportControl';
import { useLanguage } from '../i18n/LanguageProvider';

const topics = ['All notes', 'Getting around', 'First visit questions', 'Food & drink', 'Stays & neighborhoods', 'Local etiquette'];

export default function Community() {
  const { locale } = useLanguage();
  const { isLoaded, isSignedIn } = useAuth();
  const cache = useQueryClient();
  const [topic, setTopic] = useState('All notes');
  const [selectedPost, setSelectedPost] = useState<number | null>(null);
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [postTopic, setPostTopic] = useState('First visit questions');
  const [reply, setReply] = useState('');
  const params = topic === 'All notes' ? { limit: 60 } : { topic, limit: 60 };
  const posts = useListForumPosts(params, { query: { enabled: Boolean(isLoaded && isSignedIn), queryKey: getListForumPostsQueryKey(params) }, request: { credentials: 'include' } });
  const comments = useInfiniteQuery({
    queryKey: getListForumCommentsQueryKey(selectedPost ?? 0),
    enabled: Boolean(isLoaded && isSignedIn && selectedPost),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => listForumComments(selectedPost ?? 0, { limit: 30, cursor: pageParam }, { credentials: 'include', signal }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const replies = comments.data?.pages.flatMap((page) => page.comments) ?? [];
  const createPost = useCreateForumPost({ request: { credentials: 'include' } });
  const createComment = useCreateForumComment({ request: { credentials: 'include' } });

  if (!isLoaded) return <div className="page-shell"><LoadingPanel /></div>;
  if (!isSignedIn) return <AppShell eyebrow="Traveler community" title="Community" intro="Sign in to read and share conversations with other travelers."><SignInNudge>Sign in to open the traveler community.</SignInNudge></AppShell>;
  function submitPost(event: FormEvent) {
    event.preventDefault();
    if (title.trim().length < 4 || body.trim().length < 10) return;
    createPost.mutate({ data: { title: title.trim(), body: body.trim(), topic: postTopic } }, {
      onSuccess: () => { cache.invalidateQueries({ queryKey: getListForumPostsQueryKey(params) }); cache.invalidateQueries({ queryKey: getGetPointsQueryKey() }); setTitle(''); setBody(''); setShowComposer(false); },
    });
  }
  function submitReply(event: FormEvent) {
    event.preventDefault();
    if (!selectedPost || reply.trim().length < 2) return;
    createComment.mutate({ id: selectedPost, data: { body: reply.trim() } }, {
      onSuccess: async () => {
        const key = getListForumCommentsQueryKey(selectedPost);
        await cache.cancelQueries({ queryKey: key });
        // Refresh only the newest page, not every previously opened reply.
        cache.setQueryData<InfiniteData<ForumCommentList>>(key, (data) => data ? { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) } : data);
        cache.invalidateQueries({ queryKey: key });
        cache.invalidateQueries({ queryKey: getListForumPostsQueryKey(params) });
        cache.invalidateQueries({ queryKey: getGetPointsQueryKey() }); setReply('');
      },
    });
  }
  return <AppShell eyebrow="Notes from people who have just been" title="Ask the small questions." intro="Good travel advice is usually specific: which pier, what time to arrive, where to take a breather. Share what you learned." actions={<button className="button-primary" onClick={() => setShowComposer((value) => !value)}><Plus size={15} /> Start a conversation</button>}>
    {!isSignedIn && <SignInNudge>Sign in to post a question or reply with a useful local detail.</SignInNudge>}
    <div className="community-intro"><Users size={19} /><span>A traveler-to-traveler space. Be kind, be specific and verify time-sensitive details with the official operator.</span><span className="community-count">{posts.data?.total ?? 0} field notes</span></div>
    {showComposer && <form className="post-composer" onSubmit={submitPost}>
      <div className="form-panel-heading"><div><span className="mini-label">ADD A FIELD NOTE</span><h2>What would help someone arriving tomorrow?</h2></div><button type="button" className="text-button" onClick={() => setShowComposer(false)}>Close</button></div>
      <label>Topic<select value={postTopic} onChange={(event) => setPostTopic(event.target.value)}>{topics.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Title<input value={title} minLength={4} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="A good question has a place or moment in it" /></label>
      <label>Your note<textarea value={body} minLength={10} maxLength={4000} rows={4} onChange={(event) => setBody(event.target.value)} placeholder="Tell the group what you want to know, or what you found out." /></label>
      {createPost.isError && <p className="form-error">We could not post this just now. Please try again.</p>}<button className="button-primary" type="submit" disabled={!isSignedIn || createPost.isPending}>{createPost.isPending ? 'Posting…' : 'Share with travelers'} <ArrowUpRight size={14} /></button>
    </form>}
    <div className="community-layout">
      <aside className="topic-sidebar"><span className="mini-label">BROWSE BY TOPIC</span>{topics.map((item) => <button key={item} className={topic === item ? 'active' : ''} onClick={() => { setTopic(item); setSelectedPost(null); }}>{item}<span>{item === 'All notes' ? posts.data?.total ?? '—' : ''}</span></button>)}<div className="community-aside-note"><MessageCircle size={16} /><p>Recent notes stay useful when they include an area, a time of day and what changed.</p></div></aside>
      <section className="discussion-list" aria-label="Traveler discussions">
        {posts.isLoading ? <LoadingPanel label="Listening for traveler notes" /> : posts.isError ? <ErrorPanel message="The community notes did not load." retry={() => posts.refetch()} /> : (posts.data?.posts.length ?? 0) === 0 ? <div className="empty-panel"><MessageCircle size={24} /><h2>Quiet for the moment.</h2><p>Be the first to leave a practical note for the next traveler.</p>{isSignedIn && <button className="button-secondary" onClick={() => setShowComposer(true)}>Start a conversation</button>}</div> : posts.data?.posts.map((post) => <article key={post.id} className={`discussion-card ${selectedPost === post.id ? 'selected' : ''}`} data-testid={`card-discussion-${post.id}`}>
          <button className="discussion-open" onClick={() => setSelectedPost(selectedPost === post.id ? null : post.id)}><span className="topic-pill" translate="no">{post.topic}</span><span className="discussion-date">{new Date(post.createdAt).toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</span><h2 translate="no">{post.title}</h2><p translate="no">{post.body}</p><span className="discussion-meta"><span className="avatar-initial">{post.authorName.slice(0, 1)}</span><span translate="no">{post.authorName}</span><span className="reply-count"><MessageCircle size={13} />{post.replyCount} replies</span></span></button>
         <div className="discussion-report"><ReportControl targetType="forum_post" targetId={post.id} testId={`post-${post.id}`} /></div>
         {selectedPost === post.id && <div className="replies-panel">
            <div className="replies-title"><span className="mini-label">TRAVELER REPLIES · NEWEST FIRST</span><button className="text-button" onClick={() => setSelectedPost(null)}>Close</button></div>
             {comments.isLoading ? <div className="reply-loading">Loading replies…</div> : comments.isError && !comments.data ? <ErrorPanel message="Replies did not load." retry={() => comments.refetch()} /> : replies.length === 0 ? <p className="no-replies">No replies yet. A specific answer can make the next day easier.</p> : replies.map((comment) => <div className="comment-row" key={comment.id}><span className="avatar-initial">{comment.authorName.slice(0, 1)}</span><div><b translate="no">{comment.authorName}</b><time>{new Date(comment.createdAt).toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</time><p translate="no">{comment.body}</p></div><ReportControl targetType="forum_comment" targetId={comment.id} testId={`reply-${comment.id}`} /></div>)}
            {comments.isFetchNextPageError && <p className="form-error" role="alert">Older replies could not load. Try again.</p>}
            {comments.hasNextPage && <button className="button-secondary" disabled={comments.isFetching} onClick={() => comments.fetchNextPage()}>{comments.isFetchingNextPage ? 'Loading…' : 'Load older replies'}</button>}
            <form className="reply-form" onSubmit={submitReply}><input value={reply} onChange={(event) => setReply(event.target.value)} placeholder={isSignedIn ? 'Add a useful detail…' : 'Sign in to reply'} disabled={!isSignedIn} minLength={2} maxLength={3000} /><button aria-label="Send reply" disabled={!isSignedIn || createComment.isPending || reply.trim().length < 2}><Send size={15} /></button></form>{createComment.isError && <span className="form-error">Your reply could not be sent. Try again.</span>}
          </div>}
        </article>)}
      </section>
    </div>
  </AppShell>;
}
