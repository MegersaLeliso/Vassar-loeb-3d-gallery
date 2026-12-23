import { Component, type ReactNode } from 'react'

interface Props {
  onError: () => void
  children: ReactNode
}

/** If the 3D scene throws, removes it and tells the stage to show the CSS hall. */
export class SceneBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override componentDidCatch(error: unknown) {
    console.error('The 3D view stopped.', error)
    this.props.onError()
  }

  override render() {
    return this.state.failed ? null : this.props.children
  }
}
