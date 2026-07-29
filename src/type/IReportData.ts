export interface ReportData {
    uuid: string | number;
    sdkVersion: string | number;
    reportTime: string | number | Date;
    [propName: string]: unknown;
}
