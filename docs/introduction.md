# What is Sewed?

Sewed is a TypeScript library for building desktop apps with [Effect](https://effect.website/). It gives you one API for windows, workers, and native controls across [Electron and Electrobun](desktop-hosts.md).

## Why Sewed exists

In a code editor, two windows can search the same project. Closing one window should cancel its searches without interrupting the other.

```mermaid
flowchart TD
    accDescr: Each window runs its own search through a shared background worker.
    A[Window A] --> CA[Search A]
    B[Window B] --> CB[Search B]
    CA --> Search[Shared worker]
    CB --> Search
```

The search box runs in the window. A background worker indexes the files. Even one query needs code to route messages, validate the reply, and stop listening when the window closes.

With Sewed, you define a typed search service once and choose which windows can call it. Sewed validates each request and reply. Give the [shared worker](binding-composition.md#share-a-worker-without-sharing-window-lifetimes) the app's lifetime and each window its own connection. Closing a window releases just that connection.

## Where to start

[Create an app](installation.md) to try the starter, or [follow a worker call](overview.md#follow-a-worker-call) to see what happens when you click a button.
