import React from 'react';
import NumberFlow from '@number-flow/react';

interface AnimatedNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}

/** Smooth digit-rolling number (NumberFlow) tuned to the app's easing. */
export default function AnimatedNumber({
  value,
  prefix,
  suffix,
  decimals = 0,
  className,
}: AnimatedNumberProps) {
  return (
    <NumberFlow
      value={value}
      prefix={prefix}
      suffix={suffix}
      className={className}
      format={{ minimumFractionDigits: decimals, maximumFractionDigits: decimals }}
      transformTiming={{ duration: 600, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
      spinTiming={{ duration: 700, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
      opacityTiming={{ duration: 300, easing: 'ease-out' }}
    />
  );
}
