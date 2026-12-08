import React, { memo } from 'react';

type Props = {
    className?: string;
};

export const Logo = memo(({ className }: Props) => {
    return (
        <span
            className={className}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                textDecoration: 'none',
            }}>
            <img
                src="assets/yosefhalp-logo.jpg"
                alt="YosefhalpAdBloker"
                style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '2px solid #5c7cfa',
                    boxShadow: '0 0 10px rgba(92, 124, 250, 0.45)',
                    flexShrink: 0,
                }}
            />
            <span
                style={{
                    fontSize: '1.05rem',
                    lineHeight: 1.1,
                    background: 'linear-gradient(90deg, #4c6ef5 0%, #22b8cf 50%, #7950f2 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    whiteSpace: 'nowrap',
                }}>
                YosefhalpAdBloker
            </span>
        </span>
    );
});

Logo.displayName = 'Logo';
