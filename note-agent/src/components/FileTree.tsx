import { useState, useMemo, useEffect } from "react";

type Doc = {
  name: string;
  relativePath: string;
  updatedAt: number;
  sizeBytes: number;
};

type TreeNode = {
  name: string;
  path: string;
  isFolder: boolean;
  children: TreeNode[];
  doc?: Doc;
};

function buildTree(documents: Doc[]): TreeNode[] {
  const root: TreeNode[] = [];
  const map = new Map<string, TreeNode>();

  for (const doc of documents) {
    const parts = doc.relativePath.split("/");
    let currentPath = "";

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isFile = i === parts.length - 1;
      currentPath = currentPath ? `${currentPath}/${part}` : part;

      if (!map.has(currentPath)) {
        const node: TreeNode = {
          name: part,
          path: currentPath,
          isFolder: !isFile,
          children: [],
          doc: isFile ? doc : undefined,
        };
        map.set(currentPath, node);

        const parentPath = currentPath.split("/").slice(0, -1).join("/");
        if (parentPath && map.has(parentPath)) {
          map.get(parentPath)!.children.push(node);
        } else {
          root.push(node);
        }
      }
    }
  }

  return root;
}

function sortNodes(a: TreeNode, b: TreeNode): number {
  if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
  if (!a.isFolder && a.doc && b.doc) {
    return b.doc.updatedAt - a.doc.updatedAt;
  }
  return a.name.localeCompare(b.name);
}

function hasMatchingChild(node: TreeNode, filter: string): boolean {
  if (!filter) return false;
  if (node.name.toLowerCase().includes(filter.toLowerCase())) return true;
  return node.children.some((child) => hasMatchingChild(child, filter));
}

function TreeNodeItem({
  node,
  depth,
  activeDocPath,
  onOpenDocument,
  expandedFolders,
  toggleFolder,
  filter,
  onContextMenu,
}: {
  node: TreeNode;
  depth: number;
  activeDocPath: string | null;
  onOpenDocument: (path: string) => void;
  expandedFolders: Set<string>;
  toggleFolder: (path: string) => void;
  filter: string;
  onContextMenu?: (event: React.MouseEvent, path: string, isFolder: boolean) => void;
}) {
  const isExpanded = expandedFolders.has(node.path);
  const isActive = node.doc?.relativePath === activeDocPath;
  const matchesFilter = filter
    ? node.name.toLowerCase().includes(filter.toLowerCase())
    : false;

  const shouldExpand = isExpanded || (filter && hasMatchingChild(node, filter));

  if (node.isFolder) {
    return (
      <div>
        <button
          type="button"
          className={`tree-item tree-folder ${shouldExpand ? "expanded" : ""}`}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
          onClick={() => toggleFolder(node.path)}
          onContextMenu={(e) => onContextMenu?.(e, node.path, true)}
        >
          <span className="tree-chevron">{shouldExpand ? "▾" : "▸"}</span>
          <span className="tree-icon">📁</span>
          <span className="tree-name">{node.name}</span>
        </button>
        {shouldExpand && (
          <div className="tree-children">
            {node.children.sort(sortNodes).map((child) => (
              <TreeNodeItem
                key={child.path}
                node={child}
                depth={depth + 1}
                activeDocPath={activeDocPath}
                onOpenDocument={onOpenDocument}
                expandedFolders={expandedFolders}
                toggleFolder={toggleFolder}
                filter={filter}
                onContextMenu={onContextMenu}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`tree-item tree-file ${isActive ? "active" : ""} ${matchesFilter ? "highlight" : ""}`}
      style={{ paddingLeft: `${depth * 16 + 8}px` }}
      onClick={() => onOpenDocument(node.path)}
      onContextMenu={(e) => onContextMenu?.(e, node.path, false)}
    >
      <span className="tree-icon">📄</span>
      <span className="tree-name">{node.name}</span>
      <small className="tree-time">{formatRelativeTime(node.doc!.updatedAt)}</small>
    </button>
  );
}

function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function FileTree({
  documents,
  activeDocPath,
  onOpenDocument,
  filter,
  onContextMenu,
}: {
  documents: Doc[];
  activeDocPath: string | null;
  onOpenDocument: (path: string) => void;
  filter: string;
  onContextMenu?: (event: React.MouseEvent, path: string, isFolder: boolean) => void;
}) {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  const tree = useMemo(() => buildTree(documents), [documents]);

  useEffect(() => {
    if (filter) {
      const autoExpand = new Set<string>();
      const expandMatching = (nodes: TreeNode[]) => {
        for (const node of nodes) {
          if (node.isFolder && hasMatchingChild(node, filter)) {
            autoExpand.add(node.path);
          }
        }
      };
      expandMatching(tree);
      setExpandedFolders(autoExpand);
    } else {
      setExpandedFolders(new Set());
    }
  }, [filter, tree]);

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  if (tree.length === 0) {
    return <p className="status">No markdown files in this workspace yet.</p>;
  }

  return (
    <div className="tree-list">
      {tree.sort(sortNodes).map((node) => (
        <TreeNodeItem
          key={node.path}
          node={node}
          depth={0}
          activeDocPath={activeDocPath}
          onOpenDocument={onOpenDocument}
          expandedFolders={expandedFolders}
          toggleFolder={toggleFolder}
          filter={filter}
          onContextMenu={onContextMenu}
        />
      ))}
    </div>
  );
}
