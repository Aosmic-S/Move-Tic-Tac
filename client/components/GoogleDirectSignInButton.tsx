import { useEffect, useRef, useState } from 'react';
import {
  GOOGLE_OAUTH_CLIENT_ID,
  loadGoogleIdentityServices,
} from '../firebase/firebase';

interface GoogleDirectSignInButtonProps {
  disabled?: boolean;
  onCredential: (idToken: string) => void;
}

export function GoogleDirectSignInButton({
  disabled = false,
  onCredential,
}: GoogleDirectSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!GOOGLE_OAUTH_CLIENT_ID || disabled) return;
    let active = true;

    void loadGoogleIdentityServices().then((gsi) => {
      if (!active || !gsi || !containerRef.current) return;
      gsi.initialize({
        client_id: GOOGLE_OAUTH_CLIENT_ID,
        callback: (response) => {
          if (response.credential) {
            callbackRef.current(response.credential);
          }
        },
        auto_select: false,
        cancel_on_tap_outside: true,
        use_fedcm_for_prompt: true,
        use_fedcm_for_button: true,
      });

      containerRef.current.innerHTML = '';
      gsi.renderButton(containerRef.current, {
        theme: 'filled_black',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: Math.min(340, Math.max(240, containerRef.current.clientWidth || 300)),
      });
      setReady(true);
    });

    return () => {
      active = false;
    };
  }, [disabled]);

  if (!GOOGLE_OAUTH_CLIENT_ID || disabled) return null;

  return (
    <div className="pt-1">
      {ready && (
        <div className="text-[10px] font-bold uppercase tracking-wider text-[#fbf2e1]/65 mb-1.5">
          Direct In-Tab Google Sign-In
        </div>
      )}
      <div
        ref={containerRef}
        className="min-h-[40px] flex items-center justify-start overflow-hidden"
      />
    </div>
  );
}
