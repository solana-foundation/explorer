import type { ComponentType, ReactNode } from 'react';
import { Download, type IconProps } from 'react-feather';

import { triggerDownload } from '@/app/shared/lib/triggerDownload';

export function DownloadableIcon({
    data,
    filename,
    children,
}: {
    data: string;
    filename: string;
    children: ReactNode;
}) {
    const handleClick = () => triggerDownload(data, filename);

    return (
        <>
            <Download className="mr-1.5 cursor-pointer" onClick={handleClick} size={15} />
            {children}
        </>
    );
}

export function DownloadableButton({
    data,
    filename,
    children,
    type,
    icon: Icon = Download as ComponentType<IconProps>,
}: {
    data: string;
    filename: string;
    children?: ReactNode;
    type?: string;
    icon?: ComponentType<IconProps>;
}) {
    const handleDownload = () => triggerDownload(data, filename, { type });

    return (
        <div onClick={handleDownload} style={{ alignItems: 'center', cursor: 'pointer', display: 'inline-flex' }}>
            <Icon className="mr-1.5" size={15} />
            {children}
        </div>
    );
}
