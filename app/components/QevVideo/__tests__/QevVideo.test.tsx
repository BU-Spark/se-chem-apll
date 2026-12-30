import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QevVideo from '../QevVideo';

const mockPlayerVars = jest.fn();
// What YouTube calls when it has loaded the captions.
let mockApiChange: (p: unknown) => void;
let time = 0;
let state = -1;
const ytPlayer = {
  getCurrentTime: () => time,
  getDuration: () => 120,
  getPlayerState: () => state,
  pauseVideo: jest.fn(),
  playVideo: jest.fn(),
  seekTo: jest.fn(),
  setPlaybackRate: jest.fn(),
  loadModule: jest.fn(),
  getOption: jest.fn(() => [{ languageCode: 'ar' }, { languageCode: 'en' }]),
  setOption: jest.fn(),
  setVolume: jest.fn(),
  mute: jest.fn(),
  unMute: jest.fn(),
  destroy: jest.fn(),
};
jest.mock('@/app/components/NodeForm/YouTubeAuthoringPlayer', () => ({
  __esModule: true,
  // Like the real player, report ready after mounting rather than while rendering.
  default: function FakeYouTube({
    onReady,
    onApiChange,
    playerVars,
  }: {
    onReady: (p: unknown) => void;
    onApiChange: (p: unknown) => void;
    playerVars: unknown;
  }) {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    mockPlayerVars(playerVars);
    // Only once per video, even when the callback changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => onReady(ytPlayer), []);
    useEffect(() => {
      mockApiChange = onApiChange;
    }, [onApiChange]);
    return <div>youtube</div>;
  },
}));

const youTube = { videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', muxPlaybackId: null };

describe('QevVideo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    time = 0;
    state = -1;
  });

  it("hides YouTube's own controls and keyboard shortcuts so students can't skip", () => {
    render(<QevVideo {...youTube} />);
    expect(mockPlayerVars).toHaveBeenCalledWith(expect.objectContaining({ controls: 0, disablekb: 1 }));
  });

  it('plays and pauses with its own button', async () => {
    render(<QevVideo {...youTube} />);
    await userEvent.click(screen.getByRole('button', { name: 'Play video' }));
    expect(ytPlayer.playVideo).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Pause video' }));
    expect(ytPlayer.pauseVideo).toHaveBeenCalled();
  });

  it('cannot be played while a question is open', async () => {
    render(<QevVideo {...youTube} playLocked />);
    await screen.findByText('youtube');
    expect(screen.getByRole('button', { name: 'Play video' })).toBeDisabled();
  });

  // Plays the fake video up to `seconds`, so that becomes the furthest point watched.
  async function watchUntil(seconds: number) {
    time = seconds;
    await act(async () => jest.advanceTimersByTime(400));
  }

  describe('going back', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('drags back to anything watched, but never past the furthest point', async () => {
      render(<QevVideo {...youTube} />);
      await watchUntil(30);
      const bar = screen.getByRole('slider', { name: 'Video position' });
      expect(bar).toHaveAttribute('aria-valuetext', '0:30 of 2:00');

      fireEvent.change(bar, { target: { value: '10' } });
      expect(ytPlayer.seekTo).toHaveBeenLastCalledWith(10, true);
      fireEvent.change(bar, { target: { value: '90' } });
      expect(ytPlayer.seekTo).toHaveBeenLastCalledWith(30, true);
    });

    it('goes back 10 seconds, not before the start', async () => {
      render(<QevVideo {...youTube} />);
      await watchUntil(30);
      fireEvent.click(screen.getByRole('button', { name: 'Back 10 seconds' }));
      expect(ytPlayer.seekTo).toHaveBeenLastCalledWith(20, true);

      await watchUntil(4);
      fireEvent.click(screen.getByRole('button', { name: 'Back 10 seconds' }));
      expect(ytPlayer.seekTo).toHaveBeenLastCalledWith(0, true);
    });

    it("can't move while a question is open", async () => {
      render(<QevVideo {...youTube} playLocked />);
      await watchUntil(30);
      expect(screen.getByRole('slider', { name: 'Video position' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Back 10 seconds' })).toBeDisabled();
    });
  });

  it('starts where the student left, which counts as already watched', async () => {
    jest.useFakeTimers();
    render(<QevVideo {...youTube} startAt={30} />);
    await act(async () => jest.advanceTimersByTime(0));
    expect(ytPlayer.seekTo).toHaveBeenCalledWith(30, true);
    // ...and stays paused until the student presses Play.
    expect(ytPlayer.pauseVideo).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play video' })).toBeInTheDocument();

    // Seeking back works from there, but not past it.
    time = 30;
    await act(async () => jest.advanceTimersByTime(400));
    const bar = screen.getByRole('slider', { name: 'Video position' });
    fireEvent.change(bar, { target: { value: '90' } });
    expect(ytPlayer.seekTo).toHaveBeenLastCalledWith(30, true);
    jest.useRealTimers();
  });

  it('slows down but never speeds up', async () => {
    render(<QevVideo {...youTube} />);
    const speed = await screen.findByRole('combobox', { name: 'Playback speed' });
    expect([...speed.querySelectorAll('option')].map((option) => option.textContent)).toEqual(['1x', '0.75x', '0.5x']);
    await userEvent.selectOptions(speed, '0.5');
    expect(ytPlayer.setPlaybackRate).toHaveBeenCalledWith(0.5);
  });

  it('pauses when the student leaves the tab, until they press Play', async () => {
    let hidden = false;
    const hiddenSpy = jest.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    render(<QevVideo {...youTube} />);
    await userEvent.click(screen.getByRole('button', { name: 'Play video' }));

    hidden = true;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(ytPlayer.pauseVideo).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Paused while you were away');

    hidden = false;
    await userEvent.click(screen.getByRole('button', { name: 'Play video' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    hiddenSpy.mockRestore();
  });

  it('pauses when the student switches to another window, until they press Play', async () => {
    render(<QevVideo {...youTube} />);
    await userEvent.click(screen.getByRole('button', { name: 'Play video' }));

    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(ytPlayer.pauseVideo).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Paused while you were away');

    await userEvent.click(screen.getByRole('button', { name: 'Play video' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('turns captions on (in English when there is one) and off', async () => {
    render(<QevVideo {...youTube} />);
    const cc = screen.getByRole('button', { name: 'Captions' });
    await userEvent.click(cc);
    expect(ytPlayer.loadModule).toHaveBeenCalledWith('captions');
    expect(ytPlayer.setOption).toHaveBeenLastCalledWith('captions', 'track', { languageCode: 'en' });
    expect(cc).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(cc);
    expect(ytPlayer.setOption).toHaveBeenLastCalledWith('captions', 'track', {});
    expect(cc).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps captions matching the button when YouTube loads them on its own', async () => {
    render(<QevVideo {...youTube} />);
    act(() => mockApiChange(ytPlayer));
    expect(ytPlayer.setOption).toHaveBeenLastCalledWith('captions', 'track', {});

    await userEvent.click(screen.getByRole('button', { name: 'Captions' }));
    ytPlayer.setOption.mockClear();
    act(() => mockApiChange(ytPlayer));
    expect(ytPlayer.setOption).toHaveBeenLastCalledWith('captions', 'track', { languageCode: 'en' });
  });

  it("applies captions to Safari's own player when its tracks only appear after Play", async () => {
    const tracks = Object.assign(new EventTarget(), { length: 0 });
    const canPlay = jest.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe');
    // jsdom has no text tracks.
    const original = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'textTracks');
    Object.defineProperty(HTMLMediaElement.prototype, 'textTracks', { configurable: true, get: () => tracks });
    const { container, unmount } = render(<QevVideo videoUrl={null} muxPlaybackId="mux-1" />);
    fireEvent.loadedMetadata(container.querySelector('video')!);
    await userEvent.click(screen.getByRole('button', { name: 'Captions' }));

    const [french, english] = ['fr', 'en'].map((language) => ({ kind: 'subtitles', language, mode: 'disabled' }));
    Object.assign(tracks, { 0: french, 1: english, length: 2 });
    tracks.dispatchEvent(new Event('addtrack'));
    expect([french.mode, english.mode]).toEqual(['disabled', 'showing']);

    await userEvent.click(screen.getByRole('button', { name: 'Captions' }));
    expect(english.mode).toBe('disabled');
    unmount();
    canPlay.mockRestore();
    if (original) Object.defineProperty(HTMLMediaElement.prototype, 'textTracks', original);
    else Reflect.deleteProperty(HTMLMediaElement.prototype, 'textTracks');
  });

  it('starts at full volume, whatever YouTube remembers from an earlier visit', () => {
    render(<QevVideo {...youTube} />);
    expect(ytPlayer.setVolume).toHaveBeenCalledWith(100);
    expect(ytPlayer.unMute).toHaveBeenCalled();
    expect(screen.getByRole('slider', { name: 'Volume' })).toHaveValue('1');
  });

  it('changes the volume, and unmutes back to it', async () => {
    render(<QevVideo {...youTube} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '0.4' } });
    expect(ytPlayer.setVolume).toHaveBeenLastCalledWith(40);
    await userEvent.click(screen.getByRole('button', { name: 'Mute' }));
    expect(ytPlayer.mute).toHaveBeenCalled();
    expect(screen.getByRole('slider', { name: 'Volume' })).toHaveValue('0');
    await userEvent.click(screen.getByRole('button', { name: 'Unmute' }));
    expect(ytPlayer.setVolume).toHaveBeenLastCalledWith(40);
    expect(ytPlayer.unMute).toHaveBeenCalled();
  });

  it('shows the total length and marks each checkpoint on the bar once', async () => {
    jest.useFakeTimers();
    render(<QevVideo {...youTube} checkpoints={[60, 30, 30, 500]} />);
    await watchUntil(10);
    expect(screen.getByText('0:10 / 2:00')).toBeInTheDocument();
    const marks = screen.getAllByTestId('checkpoint-marker');
    expect(marks.map((mark) => mark.style.getPropertyValue('--at'))).toEqual(['0.25', '0.5']);
    expect(screen.getByRole('slider', { name: 'Video position' })).toHaveAccessibleDescription(
      'Checkpoints at 0:30, 1:00'
    );
    jest.useRealTimers();
  });

  it("counts YouTube's ended state even when it still reports an old time", async () => {
    jest.useFakeTimers();
    const onEnded = jest.fn();
    render(<QevVideo {...youTube} onEnded={onEnded} />);
    time = 0.7;
    state = 0;
    await act(async () => jest.advanceTimersByTime(400));
    expect(onEnded).toHaveBeenCalled();
    expect(screen.getByRole('slider', { name: 'Video position' })).toHaveAttribute('aria-valuetext', '2:00 of 2:00');
    jest.useRealTimers();
  });

  it('tells the page once the video reaches its end', async () => {
    jest.useFakeTimers();
    const onEnded = jest.fn();
    render(<QevVideo {...youTube} onEnded={onEnded} />);
    await act(async () => jest.advanceTimersByTime(400));
    expect(onEnded).not.toHaveBeenCalled();

    // Half a second before the end (where the dev skip lands) already counts, even while paused.
    time = 119.5;
    await act(async () => jest.advanceTimersByTime(400));
    expect(onEnded).toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('tells the page only once, even with a new callback or after rewatching the end', async () => {
    jest.useFakeTimers();
    const onEnded = jest.fn();
    const { rerender } = render(<QevVideo {...youTube} onEnded={() => onEnded()} />);
    time = 120;
    await act(async () => jest.advanceTimersByTime(400));
    rerender(<QevVideo {...youTube} onEnded={() => onEnded()} />);

    // Go back, then watch to the end again.
    time = 60;
    await act(async () => jest.advanceTimersByTime(400));
    time = 120;
    await act(async () => jest.advanceTimersByTime(400));
    expect(onEnded).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
