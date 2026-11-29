/**
 * Stands in for @radix-ui/react-dialog, which cmdk imports only for its own
 * `Command.Dialog`. The palette renders cmdk inside Base UI's dialog instead
 * (CommandDialog in src/components/ui/command.tsx), so vite.config.ts aliases
 * the package here and about 36 KB of Radix (12 KB gzip) leaves the
 * palette's chunk. Nothing ever renders these.
 */
function unused(): never {
  throw new Error(
    "cmdk's Command.Dialog is not built in: use CommandDialog from src/components/ui/command.tsx"
  );
}

export const Root = unused;
export const Portal = unused;
export const Overlay = unused;
export const Content = unused;
