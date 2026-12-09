/** Git commands by task, with what each does and a warning where it can lose work. */

export interface GitCommand {
  id: string;
  cmd: string;
  task: string;
  group: "setup" | "basics" | "branches" | "remote" | "history" | "undo" | "stash" | "tags" | "advanced";
  note?: string;
  danger?: boolean;
}

export const GIT_GROUPS: { id: GitCommand["group"]; label: string }[] = [
  { id: "setup", label: "Set up" },
  { id: "basics", label: "Everyday" },
  { id: "branches", label: "Branches" },
  { id: "remote", label: "Remotes" },
  { id: "history", label: "History" },
  { id: "undo", label: "Undo" },
  { id: "stash", label: "Stash" },
  { id: "tags", label: "Tags" },
  { id: "advanced", label: "Advanced" },
];

export const GIT_COMMANDS: GitCommand[] = [
  { id: "config-name", cmd: 'git config --global user.name "Your Name"', task: "Set the name on your commits", group: "setup" },
  { id: "config-email", cmd: 'git config --global user.email "you@example.com"', task: "Set the email on your commits", group: "setup" },
  { id: "default-branch", cmd: "git config --global init.defaultBranch main", task: "Name the first branch main in new repositories", group: "setup" },
  { id: "editor", cmd: 'git config --global core.editor "code --wait"', task: "Use VS Code for commit messages", group: "setup" },
  { id: "autocrlf", cmd: "git config --global core.autocrlf input", task: "Stop Windows line endings getting into the repository (on Mac/Linux; use true on Windows)", group: "setup" },
  { id: "list-config", cmd: "git config --list --show-origin", task: "See every setting and which file it comes from", group: "setup" },
  { id: "init", cmd: "git init", task: "Start a new repository in this folder", group: "setup" },
  { id: "clone", cmd: "git clone https://github.com/owner/repo.git", task: "Copy a repository to your computer", group: "setup" },
  { id: "clone-shallow", cmd: "git clone --depth 1 https://github.com/owner/repo.git", task: "Clone only the latest commit (fast, small)", group: "setup" },
  { id: "alias", cmd: 'git config --global alias.lg "log --oneline --graph --all --decorate"', task: "Make a shortcut: git lg", group: "setup" },

  { id: "status", cmd: "git status", task: "See what's changed and what's staged", group: "basics" },
  { id: "add", cmd: "git add path/to/file", task: "Stage a file for the next commit", group: "basics" },
  { id: "add-all", cmd: "git add -A", task: "Stage every change, including deletions", group: "basics" },
  { id: "add-patch", cmd: "git add -p", task: "Choose which parts of a file to stage", group: "basics" },
  { id: "commit", cmd: 'git commit -m "feat: add invoice export"', task: "Commit staged changes with a message", group: "basics" },
  { id: "commit-all", cmd: 'git commit -am "fix: typo"', task: "Stage tracked files and commit in one step", group: "basics", note: "New, untracked files aren't included." },
  { id: "amend", cmd: "git commit --amend", task: "Change the last commit's message or add forgotten files", group: "basics", note: "Rewrites the commit: don't amend one you've already pushed to a shared branch." },
  { id: "amend-noedit", cmd: "git commit --amend --no-edit", task: "Add staged changes to the last commit, keeping its message", group: "basics" },
  { id: "diff", cmd: "git diff", task: "See unstaged changes", group: "basics" },
  { id: "diff-staged", cmd: "git diff --staged", task: "See what's about to be committed", group: "basics" },
  { id: "rm-cached", cmd: "git rm --cached path/to/file", task: "Stop tracking a file but keep it on disk (after adding it to .gitignore)", group: "basics" },
  { id: "mv", cmd: "git mv old-name new-name", task: "Rename or move a file", group: "basics" },

  { id: "branch-list", cmd: "git branch -a", task: "List local and remote branches", group: "branches" },
  { id: "switch-create", cmd: "git switch -c feature/login", task: "Create a branch and switch to it", group: "branches" },
  { id: "switch", cmd: "git switch main", task: "Switch to another branch", group: "branches" },
  { id: "switch-back", cmd: "git switch -", task: "Go back to the branch you were on before", group: "branches" },
  { id: "rename-branch", cmd: "git branch -m new-name", task: "Rename the current branch", group: "branches" },
  { id: "delete-branch", cmd: "git branch -d feature/login", task: "Delete a branch that's been merged", group: "branches" },
  { id: "delete-branch-force", cmd: "git branch -D feature/login", task: "Delete a branch even if it isn't merged", group: "branches", danger: true, note: "Unmerged commits become unreachable; recover them from git reflog within about 90 days." },
  { id: "merge", cmd: "git merge feature/login", task: "Merge another branch into the current one", group: "branches" },
  { id: "merge-noff", cmd: "git merge --no-ff feature/login", task: "Merge with a merge commit, even when fast-forward is possible", group: "branches" },
  { id: "merge-abort", cmd: "git merge --abort", task: "Give up a merge that has conflicts", group: "branches" },
  { id: "rebase", cmd: "git rebase main", task: "Replay your branch's commits on top of main", group: "branches", note: "Rewrites your branch's commits. Fine for your own branch; avoid on shared ones." },
  { id: "rebase-continue", cmd: "git rebase --continue", task: "Carry on after fixing a rebase conflict", group: "branches" },
  { id: "rebase-abort", cmd: "git rebase --abort", task: "Cancel a rebase and go back to how things were", group: "branches" },
  { id: "branch-merged", cmd: "git branch --merged main", task: "List branches already merged into main", group: "branches" },

  { id: "remote-v", cmd: "git remote -v", task: "See where push and pull go", group: "remote" },
  { id: "remote-add", cmd: "git remote add origin https://github.com/owner/repo.git", task: "Connect a local repository to GitHub", group: "remote" },
  { id: "remote-url", cmd: "git remote set-url origin git@github.com:owner/repo.git", task: "Change the remote URL (for example, HTTPS to SSH)", group: "remote" },
  { id: "fetch", cmd: "git fetch --prune", task: "Download new commits and remove deleted remote branches", group: "remote" },
  { id: "pull", cmd: "git pull", task: "Fetch and merge the remote branch", group: "remote" },
  { id: "pull-rebase", cmd: "git pull --rebase", task: "Fetch and rebase your commits on top (no merge commit)", group: "remote" },
  { id: "push", cmd: "git push", task: "Upload your commits", group: "remote" },
  { id: "push-upstream", cmd: "git push -u origin feature/login", task: "Push a new branch and track it", group: "remote" },
  { id: "push-lease", cmd: "git push --force-with-lease", task: "Force-push after a rebase, but only if nobody else pushed meanwhile", group: "remote", danger: true },
  { id: "push-delete", cmd: "git push origin --delete feature/login", task: "Delete a branch on the remote", group: "remote", danger: true },
  { id: "push-tags", cmd: "git push --tags", task: "Push all tags", group: "remote" },

  { id: "log", cmd: "git log --oneline --graph --decorate", task: "Compact history with branch lines", group: "history" },
  { id: "log-file", cmd: "git log --follow -p -- path/to/file", task: "Every change to one file, through renames", group: "history" },
  { id: "log-author", cmd: 'git log --author="Asha" --since="2 weeks ago"', task: "Commits by someone in a time range", group: "history" },
  { id: "log-search", cmd: 'git log -S "functionName"', task: "Find the commits that added or removed some text", group: "history" },
  { id: "show", cmd: "git show <commit>", task: "See one commit's changes", group: "history" },
  { id: "blame", cmd: "git blame -L 10,30 path/to/file", task: "Who last changed each line", group: "history" },
  { id: "diff-branches", cmd: "git diff main...feature/login", task: "What a branch changed since it split from main", group: "history" },
  { id: "shortlog", cmd: "git shortlog -sn", task: "Commit counts per author", group: "history" },
  { id: "reflog", cmd: "git reflog", task: "Everywhere HEAD has been: find lost commits", group: "history" },

  { id: "restore", cmd: "git restore path/to/file", task: "Throw away unstaged changes to a file", group: "undo", danger: true, note: "Uncommitted changes are lost for good." },
  { id: "restore-staged", cmd: "git restore --staged path/to/file", task: "Unstage a file but keep the changes", group: "undo" },
  { id: "reset-soft", cmd: "git reset --soft HEAD~1", task: "Undo the last commit, keep its changes staged", group: "undo" },
  { id: "reset-mixed", cmd: "git reset HEAD~1", task: "Undo the last commit, keep its changes unstaged", group: "undo" },
  { id: "reset-hard", cmd: "git reset --hard HEAD~1", task: "Delete the last commit and its changes", group: "undo", danger: true, note: "Uncommitted work is gone; the commit can be found in git reflog for a while." },
  { id: "reset-origin", cmd: "git reset --hard origin/main", task: "Make your branch exactly match the remote", group: "undo", danger: true },
  { id: "revert", cmd: "git revert <commit>", task: "Undo a pushed commit safely with a new commit", group: "undo" },
  { id: "revert-merge", cmd: "git revert -m 1 <merge-commit>", task: "Undo a merge commit", group: "undo" },
  { id: "clean", cmd: "git clean -fd", task: "Delete untracked files and folders", group: "undo", danger: true, note: "Run git clean -nd first to see what would go." },
  { id: "checkout-file", cmd: "git restore --source=<commit> path/to/file", task: "Bring back a file as it was in an older commit", group: "undo" },

  { id: "stash", cmd: 'git stash push -m "half-done login"', task: "Put uncommitted changes aside", group: "stash" },
  { id: "stash-u", cmd: "git stash -u", task: "Stash including untracked files", group: "stash" },
  { id: "stash-list", cmd: "git stash list", task: "See stashed changes", group: "stash" },
  { id: "stash-pop", cmd: "git stash pop", task: "Bring back the latest stash and remove it from the list", group: "stash" },
  { id: "stash-apply", cmd: "git stash apply stash@{1}", task: "Apply a stash and keep it in the list", group: "stash" },
  { id: "stash-drop", cmd: "git stash drop stash@{1}", task: "Delete a stash", group: "stash", danger: true },

  { id: "tag", cmd: 'git tag -a v1.4.0 -m "Release 1.4.0"', task: "Tag a release (annotated tag)", group: "tags" },
  { id: "tag-list", cmd: 'git tag -l "v1.*"', task: "List tags matching a pattern", group: "tags" },
  { id: "tag-push", cmd: "git push origin v1.4.0", task: "Push one tag", group: "tags" },
  { id: "tag-delete", cmd: "git tag -d v1.4.0 && git push origin :refs/tags/v1.4.0", task: "Delete a tag locally and on the remote", group: "tags", danger: true },
  { id: "describe", cmd: "git describe --tags", task: "Name the current commit relative to the latest tag", group: "tags" },

  { id: "cherry-pick", cmd: "git cherry-pick <commit>", task: "Copy one commit onto the current branch", group: "advanced" },
  { id: "rebase-i", cmd: "git rebase -i HEAD~5", task: "Reorder, squash or edit the last five commits", group: "advanced", note: "Rewrites history: only on commits you haven't shared." },
  { id: "bisect", cmd: "git bisect start && git bisect bad && git bisect good v1.3.0", task: "Find the commit that introduced a bug by binary search", group: "advanced" },
  { id: "worktree", cmd: "git worktree add ../repo-hotfix hotfix/1.4.1", task: "Check out another branch in a second folder", group: "advanced" },
  { id: "submodule", cmd: "git submodule update --init --recursive", task: "Download submodules after cloning", group: "advanced" },
  { id: "sparse", cmd: "git sparse-checkout set apps/web", task: "Check out only some folders of a big repository", group: "advanced" },
  { id: "gc", cmd: "git gc", task: "Clean up and compress the repository", group: "advanced" },
  { id: "archive", cmd: "git archive --format=zip -o release.zip HEAD", task: "Export the files of a commit as a ZIP, without .git", group: "advanced" },
  { id: "filter-repo", cmd: "git filter-repo --path secrets.env --invert-paths", task: "Remove a file from all history (needs git-filter-repo)", group: "advanced", danger: true, note: "Rewrites every commit. Rotate the leaked secret too: removing it doesn't un-leak it." },
];
