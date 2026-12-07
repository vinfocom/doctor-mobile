import React from 'react';
import { Alert, Linking, Platform, Text, TouchableOpacity, View } from 'react-native';
import { WELLNESS_GENERAL_SOURCES, type WellnessSourceId } from '../lib/wellnessGeneralSources';

export default function WellnessConsentSources({ testId }: { testId: WellnessSourceId }) {
    if (Platform.OS !== 'ios') return null;

    const openSource = async (url: string) => {
        try {
            await Linking.openURL(url);
        } catch {
            Alert.alert('Unable to open link', 'Please try again later.');
        }
    };

    return (
        <View className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5">
            <Text className="text-[13px] leading-[18px] text-slate-700">
                Informational only. Not validated. Not a diagnosis. Talk to a doctor about any health concern, and before making any medical decision.
            </Text>
            <Text className="mt-2 text-[13px] font-medium leading-[18px] text-slate-500">
                General information (not a validation of this check):
            </Text>
            <View className="mt-1 flex-row flex-wrap">
                {WELLNESS_GENERAL_SOURCES[testId].map((source, index) => (
                    <React.Fragment key={source.url}>
                        {index > 0 ? <Text className="text-[12px] leading-[18px] text-slate-400">{'  |  '}</Text> : null}
                        <TouchableOpacity
                            onPress={() => void openSource(source.url)}
                            accessibilityRole="link"
                            accessibilityLabel={source.label}
                            className="py-0.5"
                        >
                            <Text className="text-[13px] leading-[18px] text-blue-700 underline">{source.label}</Text>
                        </TouchableOpacity>
                    </React.Fragment>
                ))}
            </View>
        </View>
    );
}
